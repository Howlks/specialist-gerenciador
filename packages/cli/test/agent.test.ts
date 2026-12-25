// The agent on the computer: loader, shortcuts and autostart on each system, install and remove.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { describe, expect, it } from 'vitest'
import { LOADER, agentPaths } from '../src/agent/paths.ts'
import { PartialRemovalError, WARNING_PREFIX, configure, copyPackage, storedItems, deleteLaterLine, DELETE_LATER_LAUNCHER, retryRemovalLine, markVersion, managerNode, remove, renamePatiently, routerStays, folderVersion } from '../src/agent/installation.ts'
import { PATH_CHANGED_MARK, PATH_CHANGED_NO_COPY_MARK, windowsHeader, windowsCommand, desktopOpenLinux, desktopAutostartLinux, macExecutable, infoPlistMac, launchAgentMac, windowsShortcutLines, windowsPathLines, windowsLeftoverLines, windowsRemoveShortcutLines, windowsRemovePathLines, windowsSetupScript, windowsRemoveScript } from '../src/agent/systems.ts'
import { tempFolder } from './temp-folder.ts'

const tmp = () => tempFolder('sa-cli-agente-')

describe('shortcuts and autostart', () => {
  const target = { node: 'C:\\Users\\Ana D\'Ávila\\node.exe', launcher: 'C:\\Users\\Ana D\'Ávila\\.specialist-agent\\agent\\start.mjs', version: '3.2.0', agentDir: 'C:\\A', bin: 'C:\\B', logs: 'C:\\L', autoStart: true, desktop: true }

  it('Windows: shortcuts, an Apps entry and the user PATH, with safe quotes', () => {
    const s = windowsSetupScript({ ...target, icon: 'C:\\A\\icon.ico', sizeKb: 2048 })
    expect(s).toContain("$s.TargetPath = 'C:\\Users\\Ana D''Ávila\\node.exe'")
    expect(s).toContain('function PastaDe($nome) { [Environment]::GetFolderPath($nome) }')
    expect(s).toContain("Atalho 'Programs' 'Specialist Agent' '\"C:\\Users\\Ana D''Ávila\\.specialist-agent\\agent\\start.mjs\" open'")
    expect(s).toContain("Atalho 'Desktop' 'Specialist Agent' ")
    expect(s).toContain("Atalho 'Startup' 'Specialist Agent (agente)' ")
    expect(s).toContain('agent start --background')
    expect(s).toContain('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SpecialistAgent')
    expect(s).toContain('agent uninstall')
    expect(s).not.toContain('HKLM')
    // Without autostart and without shortcut, what a previous configuration created goes away (#128).
    const nothing = windowsSetupScript({ ...target, autoStart: false, desktop: false, icon: 'x', sizeKb: 1 })
    expect(nothing).toContain("SemAtalho 'Startup' 'Specialist Agent (agente)'")
    expect(nothing).toContain("SemAtalho 'Desktop' 'Specialist Agent'")
    expect(nothing).not.toMatch(/^Atalho '(Desktop|Startup)'/m)
    expect(s).not.toMatch(/^SemAtalho /m)
    // A missing special folder does not break the remove list: each shortcut goes in on its own, through the same function.
    const remove = windowsRemoveScript('C:\\B', 'C:\\A\\start.mjs')
    expect(remove).toContain('function PastaDe($nome) { [Environment]::GetFolderPath($nome) }')
    for (const shortcut of ["'Programs' 'Specialist Agent'", "'Desktop' 'Specialist Agent'", "'Startup' 'Specialist Agent (agente)'"]) expect(remove).toContain(`$atalhos += @(ArquivoDoAtalho ${shortcut} | Where-Object { DoAgente $_ })`)
    // Only the agent's shortcuts: the ones whose arguments carry the loader.
    expect(remove).toContain("IndexOf('C:\\A\\start.mjs', [StringComparison]::OrdinalIgnoreCase)")
    expect(s + nothing + remove).not.toContain('Join-Path ([Environment]::GetFolderPath')
    // The user's PATH is read and written raw, through the registry: no SetEnvironmentVariable('Path'), which writes fixed text.
    for (const script of [s, windowsRemoveScript('C:\\B', 'C:\\A\\start.mjs')]) {
      expect(script).toContain('DoNotExpandEnvironmentNames')
      expect(script).not.toMatch(/SetEnvironmentVariable\('Path'/)
    }
    expect(s).toContain("[IO.File]::WriteAllText('C:\\A\\path-before.txt', $p")
    expect(s).toContain(`[Console]::Out.WriteLine('${PATH_CHANGED_MARK}')`)
    // Remove checks what stayed and exits with 1.
    expect(windowsRemoveScript('C:\\B', 'C:\\A\\start.mjs')).toContain('if ($sobras.Count) {')
    expect(windowsRemoveScript('C:\\B', 'C:\\A\\start.mjs')).toContain('exit 1')
    expect(windowsCommand('C:\\n\\node.exe', 'C:\\a\\start.mjs')).toBe('@echo off\r\nsetlocal DisableDelayedExpansion\r\n"C:\\n\\node.exe" "C:\\a\\start.mjs" %*\r\n')
    // The .cmd that called remove is still running: the folders go away later, with each path in quotes, and the cmd tries again
    // every 2 s while one is still there, 15 times at most (core/cli-open-and-agent.md R16).
    expect(deleteLaterLine(['C:\\Users\\Tom & Ana\\.specialist-agent\\bin', 'C:\\N'])).toBe(
      '"for /l %i in (1,1,15) do (ping -n 3 127.0.0.1 >nul & rmdir /s /q "C:\\Users\\Tom & Ana\\.specialist-agent\\bin" & rmdir /s /q "C:\\N" & if not exist "C:\\Users\\Tom & Ana\\.specialist-agent\\bin" if not exist "C:\\N" exit)"',
    )
    // A hidden PowerShell starts that cmd with a hidden console, so its pings open no window.
    expect(Buffer.from(DELETE_LATER_LAUNCHER, 'base64').toString('utf16le')).toBe(
      'Start-Process -FilePath $env:ComSpec -ArgumentList $env:SA_DELETE_LINE -WindowStyle Hidden -WorkingDirectory (Get-Location).Path',
    )
  })

  it('Mac: an app that opens the manager and a LaunchAgent that lets the update restart', () => {
    expect(infoPlistMac('3.2.0')).toContain('<key>LSUIElement</key><true/>')
    expect(macExecutable("/Users/ana/n'ode", '/Users/ana/x.mjs')).toContain("exec '/Users/ana/n'\\''ode' '/Users/ana/x.mjs' open")
    const plist = launchAgentMac({ node: '/a&b/node', launcher: '/c/start.mjs', logs: '/l' })
    expect(plist).toContain('<string>/a&amp;b/node</string>')
    expect(plist).toContain('<key>AbandonProcessGroup</key><true/>')
    expect(plist).toContain('<key>KeepAlive</key><false/>')
    expect(plist).toContain('<string>/c/start.mjs</string>\n    <string>agent</string>\n    <string>start</string>\n  </array>')
  })

  it('Linux: a menu entry and session autostart with the Exec escaped', () => {
    expect(desktopOpenLinux({ node: '/home/a/node', launcher: '/home/a/$x.mjs' }, '/i.png')).toContain('Exec="/home/a/node" "/home/a/\\$x.mjs" "open"')
    expect(desktopAutostartLinux({ node: '/n', launcher: '/c' })).toContain('"agent" "start" "--background"')
  })

  it('Linux: % in the path becomes %% in Exec (otherwise it is a field code)', () => {
    expect(desktopOpenLinux({ node: '/home/a/100%/node', launcher: '/home/a/%u.mjs' }, '/i.png')).toContain('Exec="/home/a/100%%/node" "/home/a/%%u.mjs" "open"')
  })
})

describe('Windows: a command with an accent, the user PATH and a removal that checks (#128)', () => {
  const noRun = () => ({ status: 0, stdout: '', stderr: '' })
  const outsideWindows = process.platform !== 'win32'
  const reg = (...args: string[]) => spawnSync('reg.exe', args, { encoding: 'utf8' })
  const quote = (s: string) => "'" + s.replace(/'/g, "''") + "'"
  const linesFrom = (output: string) => output.split(/\r?\n/).filter(Boolean)
  /** Runs lines in Windows PowerShell, as the agent does (UTF-16 in base64, output read as UTF-8, no window). */
  const rawPs = (lines: string[]) => spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(lines.join('\n'), 'utf16le').toString('base64')], { encoding: 'utf8', windowsHide: true, timeout: 60000 })
  const ps = (lines: string[], preference: 'Stop' | 'SilentlyContinue' = 'Stop') => rawPs([`$ErrorActionPreference = '${preference}'`, ...lines])

  it('the .cmd stays ASCII only when the path is in the home folder, and doubles the %', () => {
    const cmd = windowsCommand('C:\\Users\\João\\.specialist-agent\\node\\node.exe', 'C:\\Users\\João\\.specialist-agent\\agent\\start.mjs', 'C:\\Users\\João')
    expect(cmd).toBe('@echo off\r\nsetlocal DisableDelayedExpansion\r\n"%USERPROFILE%\\.specialist-agent\\node\\node.exe" "%USERPROFILE%\\.specialist-agent\\agent\\start.mjs" %*\r\n')
    expect(windowsCommand('C:\\Program Files\\nodejs\\node.exe', 'c:\\users\\joão\\x\\start.mjs', 'C:\\Users\\João\\')).toContain('"C:\\Program Files\\nodejs\\node.exe" "%USERPROFILE%\\x\\start.mjs" %*')
    expect(windowsCommand('C:\\100%\\node.exe', 'C:\\a\\i.mjs')).toContain('"C:\\100%%\\node.exe"')
    // Outside the home folder and with an accent: the console switches to UTF-8 only while the command runs.
    const outside = windowsCommand('D:\\Programação\\node.exe', 'D:\\Programação\\start.mjs', 'C:\\Users\\João')
    expect(outside.startsWith('@echo off\r\nsetlocal DisableDelayedExpansion\r\nfor /f ')).toBe(true)
    expect(outside.match(/setlocal/g)).toHaveLength(1)
    expect(outside).toContain('chcp 65001 >nul\r\n"D:\\Programação\\node.exe" "D:\\Programação\\start.mjs" %*\r\n')
    expect(outside).toContain('if defined SA_CODEPAGE chcp %SA_CODEPAGE% >nul')
    expect(outside.endsWith('exit /b %SA_EXIT%\r\n')).toBe(true)
  })

  // The CI flake: the agent's Node was still ending when the single rmdir ran, and ~/.specialist-agent stayed for good.
  it.skipIf(outsideWindows)('the separate cmd tries again while a file is held, deletes once it is free and stops early', async () => {
    const dir = join(tmp(), 'Tom & Ana (casa) Conceição')
    const node = join(dir, 'node')
    const bin = join(dir, 'bin')
    const make = () => {
      for (const p of [node, bin]) mkdirSync(p, { recursive: true })
      writeFileSync(join(node, 'node.exe'), 'x')
      writeFileSync(join(bin, 'specialist-agent.cmd'), 'x')
    }
    // `ms` is the whole run; `afterGone` is how long the cmd lived after both folders were gone, which a busy machine does
    // not stretch the way it stretches the start of cmd.exe and of each ping.
    const deleteNow = () =>
      new Promise<{ ms: number; afterGone: number; status: number | null }>((ok) => {
        const t0 = Date.now()
        let gone = 0
        const watch = setInterval(() => {
          if (!gone && !existsSync(bin) && !existsSync(node)) gone = Date.now()
        }, 20)
        const p = spawn('cmd.exe', ['/d', '/s', '/c', deleteLaterLine([bin, node])], { stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true })
        p.on('close', (status) => {
          clearInterval(watch)
          const end = Date.now()
          ok({ ms: end - t0, afterGone: end - (gone || end), status })
        })
      })
    // Another program holds node.exe for 5 s without sharing delete, like a Node that is still ending.
    make()
    const locker = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$f = [IO.File]::Open(${quote(join(node, 'node.exe'))}, 'Open', 'Read', 'Read'); [Console]::Out.WriteLine('preso'); Start-Sleep -Seconds 5; $f.Close()`], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
    let held = { ms: 0 }
    try {
      await new Promise<void>((ok) => locker.stdout!.on('data', (d) => String(d).includes('preso') && ok()))
      held = await deleteNow()
      expect([existsSync(bin), existsSync(node)]).toEqual([false, false])
      // The first try (about 2 s) failed on the held file: only a later one deleted it.
      expect(held.ms).toBeGreaterThan(3500)
      expect(held.ms).toBeLessThan(25000)
    } finally {
      locker.kill()
    }
    // Nothing held: one try, and the cmd ends right after it. Another try would wait about 2 s more (ping -n 3) after the
    // folders are gone, and the held run above needed at least two more tries than this one.
    make()
    const free = await deleteNow()
    expect([existsSync(bin), existsSync(node)]).toEqual([false, false])
    expect(free.afterGone).toBeLessThan(1500)
    expect(free.ms).toBeLessThan(held.ms)
  }, 60000)

  it.skipIf(outsideWindows)('the .cmd really runs in a folder with an accent, through both paths, and returns the exit code', () => {
    const profile = join(tmp(), 'João Sá')
    mkdirSync(join(profile, 'sub'), { recursive: true })
    const echoScript = join(profile, 'sub', 'eco.mjs')
    writeFileSync(echoScript, 'console.log(JSON.stringify(process.argv.slice(2)))\nprocess.exit(3)\n')
    const file = join(profile, 'specialist-agent.cmd')
    const withProfile = windowsCommand(process.execPath, echoScript, profile)
    const noProfile = windowsCommand(process.execPath, echoScript)
    expect(withProfile).not.toContain('chcp')
    expect(noProfile).toContain('chcp 65001')
    for (const text of [withProfile, noProfile]) {
      writeFileSync(file, text)
      const r = spawnSync('cmd.exe', ['/d', '/s', '/c', `""${file}" um "dois tres""`], { encoding: 'utf8', windowsVerbatimArguments: true, env: { ...process.env, USERPROFILE: profile }, timeout: 30000 })
      expect(r.stdout).toContain('["um","dois tres"]')
      expect(r.status).toBe(3)
    }
  }, 60000)

  // With delayed expansion on (cmd /v:on, or through the registry), cmd eats the ! in the path, even the one coming from %USERPROFILE%.
  it.skipIf(outsideWindows)('the .cmd opens a path with ! with delayed expansion on or off, through both paths', () => {
    const profile = join(tmp(), 'Ana! Sá')
    mkdirSync(join(profile, 'sub'), { recursive: true })
    const echoScript = join(profile, 'sub', 'eco.mjs')
    writeFileSync(echoScript, 'console.log(JSON.stringify(process.argv.slice(2)))\nprocess.exit(3)\n')
    const withProfile = windowsCommand(process.execPath, echoScript, profile)
    const noProfile = windowsCommand(process.execPath, echoScript)
    expect(withProfile).not.toContain('chcp')
    expect(noProfile).toContain('chcp 65001')
    for (const text of [withProfile, noProfile]) {
      writeFileSync(join(profile, 'specialist-agent.cmd'), text)
      for (const expansion of ['/v:off', '/v:on']) {
        // The .cmd is called by name, from its own folder: on the command line, /v:on would eat the ! before the .cmd opens.
        const r = spawnSync('cmd.exe', [expansion, '/d', '/s', '/c', '".\\specialist-agent.cmd um "dois tres""'], { cwd: profile, encoding: 'utf8', windowsVerbatimArguments: true, env: { ...process.env, USERPROFILE: profile }, timeout: 30000 })
        expect(r.stdout, expansion).toContain('["um","dois tres"]')
        expect(r.status, expansion).toBe(3)
      }
    }
  }, 60000)

  it('with a test\'s key, the script does not carry the warning that opens the real environment', () => {
    const warning = "SetEnvironmentVariable('SPECIALIST_AGENT_AVISO'"
    for (const lines of [windowsPathLines('C:\\B', 'C:\\c.txt', 'Software\\Teste'), windowsRemovePathLines('C:\\B', 'Software\\Teste')]) expect(lines.join('\n')).not.toContain(warning)
    for (const lines of [windowsPathLines('C:\\B', 'C:\\c.txt'), windowsRemovePathLines('C:\\B')]) expect(lines.join('\n')).toContain(warning)
  })

  // Runs real PowerShell, but on a test-only key: the user's Environment is not touched.
  it.skipIf(outsideWindows)('the user PATH keeps its type and variables, and the copy stores the previous value', () => {
    const key = `Software\\SpecialistAgentTeste-${process.pid}-${Date.now()}`
    const read = () => {
      const m = /Path\s+(REG_\w+)\s+(.*)/.exec(reg('query', `HKCU\\${key}`, '/v', 'Path').stdout)
      return m ? [m[1], m[2]!.trim()] : null
    }
    const bin = 'C:\\Users\\Ana\\.specialist-agent\\bin'
    const copy = join(tmp(), 'path-before.txt')
    try {
      reg('add', `HKCU\\${key}`, '/v', 'Path', '/t', 'REG_EXPAND_SZ', '/d', '%USERPROFILE%\\bin;C:\\x;', '/f')
      expect(linesFrom(ps(windowsPathLines(bin, copy, key)).stdout)).toEqual([PATH_CHANGED_MARK])
      expect(read()).toEqual(['REG_EXPAND_SZ', `%USERPROFILE%\\bin;C:\\x;${bin}`])
      expect(readFileSync(copy, 'utf8')).toBe('%USERPROFILE%\\bin;C:\\x;')
      // Again: the folder is already there, nothing changes and nothing is notified.
      expect(ps(windowsPathLines(bin, copy, key)).stdout).not.toContain(PATH_CHANGED_MARK)
      expect(read()).toEqual(['REG_EXPAND_SZ', `%USERPROFILE%\\bin;C:\\x;${bin}`])
      ps(windowsRemovePathLines(bin, key))
      expect(read()).toEqual(['REG_EXPAND_SZ', '%USERPROFILE%\\bin;C:\\x'])
      // Without the folder in PATH, remove does not rewrite the value.
      reg('add', `HKCU\\${key}`, '/v', 'Path', '/t', 'REG_SZ', '/d', 'C:\\a;;C:\\b;', '/f')
      ps(windowsRemovePathLines(bin, key))
      expect(read()).toEqual(['REG_SZ', 'C:\\a;;C:\\b;'])
      // Plain text stays plain text.
      ps(windowsPathLines(bin, copy, key))
      expect(read()).toEqual(['REG_SZ', `C:\\a;;C:\\b;${bin}`])
      // PATH missing or empty: there is no previous value. The backup from another installation goes away and the marker is different.
      const absent = () => reg('delete', `HKCU\\${key}`, '/v', 'Path', '/f')
      const empty = () => reg('add', `HKCU\\${key}`, '/v', 'Path', '/t', 'REG_SZ', '/d', '', '/f')
      for (const [prepare, type] of [[absent, 'REG_EXPAND_SZ'], [empty, 'REG_SZ']] as const) {
        prepare()
        writeFileSync(copy, 'valor de outra instalação')
        expect(linesFrom(ps(windowsPathLines(bin, copy, key)).stdout)).toEqual([PATH_CHANGED_NO_COPY_MARK])
        expect(existsSync(copy)).toBe(false)
        expect(read()).toEqual([type, bin])
      }
    } finally {
      reg('delete', `HKCU\\${key}`, '/f')
    }
  }, 120000)

  it.skipIf(outsideWindows)('the end of the remove script lists what was left and exits with 1; with nothing left, it exits with 0', () => {
    const key = `Software\\SpecialistAgentTeste-${process.pid}-${Date.now()}-sobras`
    const bin = 'C:\\Users\\Ana\\.specialist-agent\\bin'
    const dir = tmp()
    const remained = join(dir, 'ficou.lnk')
    writeFileSync(remained, 'x')
    const shortcuts = `$atalhos = @(${quote(remained)}, ${quote(join(dir, 'saiu.lnk'))})`
    try {
      reg('add', `HKCU\\${key}`, '/v', 'Path', '/t', 'REG_EXPAND_SZ', '/d', `C:\\x;${bin}`, '/f')
      const withLeftover = ps([shortcuts, `$bin = ${quote(bin)}`, ...windowsLeftoverLines([`HKCU:\\${key}`, `HKCU:\\${key}-nao-existe`], key)], 'SilentlyContinue')
      expect(withLeftover.stdout.split(/\r?\n/).filter(Boolean)).toEqual([remained, `HKCU:\\${key}`, 'PATH'])
      expect(withLeftover.status).toBe(1)
      rmSync(remained)
      const clean = ps([shortcuts, ...windowsRemovePathLines(bin, key), ...windowsLeftoverLines([`HKCU:\\${key}-nao-existe`], key)], 'SilentlyContinue')
      expect(clean.stdout.trim()).toBe('')
      expect(clean.status).toBe(0)
    } finally {
      reg('delete', `HKCU\\${key}`, '/f')
    }
  }, 120000)

  // The test .lnk files live in temporary folders: the real Start menu, desktop and Startup folder are not involved.
  it.skipIf(outsideWindows)('shortcuts in test folders: configure creates and removes, remove removes, and a missing folder is skipped with SEM-PASTA', async () => {
    const dir = tmp()
    const folders = { Programs: join(dir, 'Programas'), Desktop: join(dir, 'Área de Trabalho'), Startup: join(dir, 'Inicializar') }
    for (const p of Object.values(folders)) mkdirSync(p)
    const target = { node: process.execPath, launcher: join(dir, 'start.mjs'), icon: join(dir, 'icon.ico') }
    const lnk = { Programs: join(folders.Programs, 'Specialist Agent.lnk'), Desktop: join(folders.Desktop, 'Specialist Agent.lnk'), Startup: join(folders.Startup, 'Specialist Agent (agente).lnk') }
    const exist = () => [existsSync(lnk.Programs), existsSync(lnk.Desktop), existsSync(lnk.Startup)]
    const cfg = (desktop: boolean, autoStart: boolean, p = folders) => {
      const r = rawPs([...windowsHeader('Stop'), ...windowsShortcutLines({ ...target, desktop, autoStart }, p)])
      return [r.status, r.stderr, linesFrom(r.stdout)]
    }
    expect(cfg(true, true)).toEqual([0, '', []])
    expect(exist()).toEqual([true, true, true])
    const readBack = rawPs([...windowsHeader('Stop'), `$s = (New-Object -ComObject WScript.Shell).CreateShortcut(${quote(lnk.Startup)})`, '[Console]::Out.WriteLine($s.TargetPath)', '[Console]::Out.WriteLine($s.Arguments)'])
    expect(linesFrom(readBack.stdout)).toEqual([process.execPath, `"${target.launcher}" agent start --background`])
    // Without the requested shortcut, what the previous configuration created goes away.
    expect(cfg(false, false)).toEqual([0, '', []])
    expect(exist()).toEqual([true, false, false])
    // Desktop missing: the script does not stop (it used to, even with --no-desktop) and warns.
    const noDesktop = { ...folders, Desktop: '' }
    expect(cfg(false, true, noDesktop)).toEqual([0, '', ['SEM-PASTA Desktop']])
    expect(cfg(true, true, noDesktop)).toEqual([0, '', ['SEM-PASTA Desktop']])
    expect(exist()).toEqual([true, false, true])
    expect(cfg(true, false, { Programs: '', Desktop: '', Startup: '' })).toEqual([0, '', ['SEM-PASTA Programs', 'SEM-PASTA Desktop', 'SEM-PASTA Startup']])
    // Remove, with the leftover check at the end (the test key does not exist: nothing is created in the registry).
    expect(cfg(true, true)).toEqual([0, '', []])
    const key = `Software\\SpecialistAgentTeste-${process.pid}-${Date.now()}-pastas`
    const rem = (p = folders) => {
      const r = rawPs([...windowsHeader('SilentlyContinue'), ...windowsRemoveShortcutLines(target.launcher, p), `$bin = ${quote('C:\\B')}`, ...windowsLeftoverLines([`HKCU:\\${key}`], key)])
      return [r.status, linesFrom(r.stdout)]
    }
    // Without the desktop, the other two go away (before, the whole list failed and none went away) and the script exits with 0.
    expect(rem(noDesktop)).toEqual([0, ['SEM-PASTA Desktop']])
    expect(exist()).toEqual([false, true, false])
    expect(rem()).toEqual([0, []])
    expect(exist()).toEqual([false, false, false])
    // A shortcut of the agent that does not go away (another program holds it open, without sharing delete) is still a
    // leftover, next to the folder warning.
    expect(cfg(false, false)).toEqual([0, '', []])
    const locker = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$f = [IO.File]::Open(${quote(lnk.Programs)}, 'Open', 'Read', 'Read'); [Console]::Out.WriteLine('preso'); Start-Sleep -Seconds 90`], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
    try {
      await new Promise<void>((ok) => locker.stdout!.on('data', (d) => String(d).includes('preso') && ok()))
      expect(rem({ ...folders, Startup: '' })).toEqual([1, ['SEM-PASTA Startup', lnk.Programs]])
    } finally {
      locker.kill()
    }
  }, 180000)

  it.skipIf(outsideWindows)("a shortcut with the agent's name that points elsewhere is the user's: --no-desktop and remove leave it, and it is not a leftover", () => {
    const dir = tmp()
    const folders = { Programs: join(dir, 'Programas'), Desktop: join(dir, 'Área de Trabalho'), Startup: join(dir, 'Inicializar') }
    for (const p of Object.values(folders)) mkdirSync(p)
    const target = { node: process.execPath, launcher: join(dir, 'agent', 'start.mjs'), icon: join(dir, 'icon.ico') }
    const lnk = { Programs: join(folders.Programs, 'Specialist Agent.lnk'), Desktop: join(folders.Desktop, 'Specialist Agent.lnk'), Startup: join(folders.Startup, 'Specialist Agent (agente).lnk') }
    // The user's own shortcuts, with the same names, to another program; one of them points to a loader in another folder.
    const foreign = (file: string, args: string) =>
      rawPs([...windowsHeader('Stop'), `$s = (New-Object -ComObject WScript.Shell).CreateShortcut(${quote(file)})`, `$s.TargetPath = ${quote(process.execPath)}`, `$s.Arguments = ${quote(args)}`, '$s.Save()'])
    expect(foreign(lnk.Desktop, '"C:\\outro\\app.mjs" open').status).toBe(0)
    expect(foreign(lnk.Startup, `"${join(dir, 'outra', 'start.mjs')}" agent start --background`).status).toBe(0)
    const r = rawPs([...windowsHeader('Stop'), ...windowsShortcutLines({ ...target, desktop: false, autoStart: false }, folders)])
    expect([r.status, r.stderr]).toEqual([0, ''])
    expect([existsSync(lnk.Programs), existsSync(lnk.Desktop), existsSync(lnk.Startup)]).toEqual([true, true, true])
    const key = `Software\\SpecialistAgentTeste-${process.pid}-${Date.now()}-alheio`
    // The loader is compared without case: the agent's own Start menu shortcut goes away, the user's two stay.
    const removed = rawPs([...windowsHeader('SilentlyContinue'), ...windowsRemoveShortcutLines(target.launcher.toUpperCase(), folders), `$bin = ${quote('C:\\B')}`, ...windowsLeftoverLines([`HKCU:\\${key}`], key)])
    expect([removed.status, linesFrom(removed.stdout)]).toEqual([0, []])
    expect([existsSync(lnk.Programs), existsSync(lnk.Desktop), existsSync(lnk.Startup)]).toEqual([false, true, true])
  }, 180000)

  it('a missing special folder becomes a warning: configure only claims the shortcut it created and remove says the one there was left', () => {
    const c = agentPaths('win', tmp())
    const base = { os: 'win' as const, c, node: 'C:\\node\\node.exe', version: '3.2.0', distDir: join(tmp(), 'dist') }
    const withOutput = (stdout: string, status = 0) => () => ({ status, stdout, stderr: '' })
    const warnings = (done: string[]) => done.filter((f) => f.startsWith(WARNING_PREFIX)).map((f) => f.slice(WARNING_PREFIX.length))
    const autostarts = 'o agente liga sozinho quando você entra no computador'
    const normal = configure({ ...base, autoStart: true, desktop: true, run: noRun })
    expect(normal).toContain('atalho no menu Iniciar e na área de trabalho')
    expect(normal).toContain(autostarts)
    expect(warnings(normal)).toEqual([])
    const missingTwo = configure({ ...base, autoStart: true, desktop: true, run: withOutput('SEM-PASTA Desktop\r\nSEM-PASTA Startup\r\n') })
    expect(missingTwo).toContain('atalho no menu Iniciar')
    expect(missingTwo).not.toContain(autostarts)
    expect(warnings(missingTwo)).toEqual(['a pasta da área de trabalho não foi encontrada, então o atalho de lá não foi criado', 'a pasta Inicializar não foi encontrada, então o agente não vai ligar sozinho quando você entrar no computador'])
    // With no shortcut and no autostart requested, the script was only going to remove what there was: the warning says the one there stayed.
    const onlyRemoving = configure({ ...base, autoStart: false, desktop: false, run: withOutput('SEM-PASTA Programs\r\nSEM-PASTA Desktop\r\nSEM-PASTA Startup\r\n') })
    expect(onlyRemoving.some((f) => f.startsWith('atalho '))).toBe(false)
    expect(warnings(onlyRemoving)).toEqual(['a pasta do menu Iniciar não foi encontrada, então o atalho de lá não foi criado', 'a pasta da área de trabalho não foi encontrada: se havia um atalho lá, ele ficou', 'a pasta Inicializar não foi encontrada: se havia um atalho lá, ele ficou'])
    // On remove, the SEM-PASTA line is not a leftover: it becomes a warning, with or without something else that stayed.
    let stopped: PartialRemovalError | undefined
    try {
      remove({ os: 'win', c, all: false, run: withOutput('SEM-PASTA Desktop\r\nPATH\r\n', 1) })
    } catch (e) {
      stopped = e as PartialRemovalError
    }
    expect(stopped).toBeInstanceOf(PartialRemovalError)
    expect(stopped!.message).toContain('(ficou no Windows: PATH)')
    expect(warnings(stopped!.done)).toEqual(['a pasta da área de trabalho não foi encontrada: se havia um atalho lá, ele ficou'])
    expect(() => remove({ os: 'win', c, all: false, run: withOutput('SEM-PASTA Desktop\r\n', 1) })).toThrow(/PowerShell não terminou/)
    expect(warnings(remove({ os: 'win', c, all: false, run: withOutput('SEM-PASTA Startup\r\n'), eraseLater: () => undefined }))).toEqual(['a pasta Inicializar não foi encontrada: se havia um atalho lá, ele ficou'])
  })

  it('both scripts start by silencing progress and setting the output to UTF-8; the configure one carries the trap', () => {
    const regular = ["$ProgressPreference = 'SilentlyContinue'", '[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false']
    const trap = 'trap { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }'
    expect(windowsHeader('Stop')).toEqual([...regular, "$ErrorActionPreference = 'Stop'", trap])
    expect(windowsHeader('SilentlyContinue')).toEqual([...regular, "$ErrorActionPreference = 'SilentlyContinue'"])
    const configure = windowsSetupScript({ node: 'C:\\n.exe', launcher: 'C:\\A\\start.mjs', version: '3.2.0', agentDir: 'C:\\A', bin: 'C:\\B', logs: 'C:\\L', icon: 'C:\\A\\icon.ico', sizeKb: 1, autoStart: true, desktop: true })
    expect(configure.split('\n').slice(0, 4)).toEqual(windowsHeader('Stop'))
    expect(windowsRemoveScript('C:\\B', 'C:\\A\\start.mjs').split('\n').slice(0, 3)).toEqual(windowsHeader('SilentlyContinue'))
    expect(windowsRemoveScript('C:\\B', 'C:\\A\\start.mjs')).not.toContain('trap {')
  })

  // The same spawnSync as `runCommand` (output read as UTF-8), with a snippet in place of the whole script.
  it.skipIf(outsideWindows)('with the header, the script error reaches Node readable and the path with an accent arrives whole', () => {
    const filePath = 'C:\\Users\\João\\OneDrive\\Área de Trabalho\\Specialist Agent.lnk'
    const failure = rawPs([...windowsHeader('Stop'), '$ws = New-Object -ComObject WScript.Shell', `throw ${quote(`não deu em ${filePath}`)}`, "[Console]::Out.WriteLine('não chega aqui')"])
    expect(failure.stderr.trim()).toBe(`não deu em ${filePath}`)
    expect(failure.stderr).not.toContain('CLIXML')
    expect(failure.stdout).toBe('')
    expect(failure.status).toBe(1)
    // Error from a command (not only from a throw): also comes out as text and stops the script.
    const command = rawPs([...windowsHeader('Stop'), "Join-Path '' 'x.lnk'", "[Console]::Out.WriteLine('não chega aqui')"])
    expect(command.stderr.trim()).not.toBe('')
    expect(command.stderr).not.toMatch(/CLIXML|<Objs/)
    expect(command.stdout).toBe('')
    expect(command.status).toBe(1)
    // The line for a leftover, as the remove script writes it.
    const leftover = rawPs([...windowsHeader('SilentlyContinue'), `[Console]::Out.WriteLine(${quote(filePath)})`, 'exit 1'])
    expect(linesFrom(leftover.stdout)).toEqual([filePath])
    expect(leftover.stderr).toBe('')
    expect(leftover.status).toBe(1)
  }, 120000)

  // Only the parser: the whole scripts touch real shortcuts and keys and never run in the tests.
  it.skipIf(outsideWindows)('the whole Windows scripts have no syntax error in PowerShell', () => {
    const dir = tmp()
    const target = { node: "C:\\Users\\Ana D'Ávila\\node.exe", launcher: 'C:\\A\\start.mjs', version: '3.2.0', agentDir: 'C:\\A', bin: 'C:\\B', logs: 'C:\\L', icon: 'C:\\A\\icon.ico', sizeKb: 1 }
    const scripts = {
      setup: windowsSetupScript({ ...target, autoStart: true, desktop: true }),
      noShortcuts: windowsSetupScript({ ...target, autoStart: false, desktop: false, protocol: false }),
      remove: windowsRemoveScript('C:\\B', 'C:\\A\\start.mjs'),
      // Curly apostrophe in the user name: PowerShell also closes the string with it.
      curlyQuote: windowsSetupScript({ ...target, node: `C:\\Users\\D${String.fromCharCode(0x2019)}Angelo\\node.exe`, bin: `C:\\Users\\D${String.fromCharCode(0x2019)}Angelo\\bin`, autoStart: true, desktop: true }),
      removeCurlyQuote: windowsRemoveScript(`C:\\Users\\D${String.fromCharCode(0x2018)}Angelo\\bin`, `C:\\Users\\D${String.fromCharCode(0x2018)}Angelo\\.specialist-agent\\agent\\start.mjs`),
    }
    for (const [name, text] of Object.entries(scripts)) {
      const file = join(dir, `${name}.ps1`)
      // With the UTF-8 mark at the start, PowerShell 5.1 reads the file's accents.
      writeFileSync(file, String.fromCharCode(0xfeff) + text)
      const r = ps(['$erros = $null', `[void][System.Management.Automation.Language.Parser]::ParseFile(${quote(file)}, [ref]$null, [ref]$erros)`, '$erros | ForEach-Object { [Console]::Out.WriteLine($_.Message) }', 'exit @($erros).Count'])
      expect(r.stdout.trim(), name).toBe('')
      expect(r.status, name).toBe(0)
    }
  }, 120000)

  it('configure warns when the user PATH changed and when Node comes from a version manager', () => {
    const c = agentPaths('win', tmp())
    const base = { os: 'win' as const, c, version: '3.2.0', distDir: join(tmp(), 'dist'), autoStart: false, desktop: false }
    const changed = configure({ ...base, node: 'C:\\node\\node.exe', run: () => ({ status: 0, stdout: `${PATH_CHANGED_MARK}\r\n`, stderr: '' }) })
    expect(changed.some((f) => f.includes('PATH do seu usuário') && f.includes(join(c.root, 'path-before.txt')))).toBe(true)
    expect(changed.some((f) => f.startsWith(WARNING_PREFIX))).toBe(false)
    // PATH that was empty: it changed, but there is no backup to mention.
    const noCopy = configure({ ...base, node: 'C:\\node\\node.exe', run: () => ({ status: 0, stdout: `${PATH_CHANGED_NO_COPY_MARK}\r\n`, stderr: '' }) })
    expect(noCopy.some((f) => f.includes('PATH do seu usuário') && f.includes('vazio'))).toBe(true)
    expect(noCopy.join(' ')).not.toContain('path-before.txt')
    const equal = configure({ ...base, node: 'C:\\Users\\a\\AppData\\Local\\mise\\installs\\node\\24.1.0\\node.exe', run: noRun })
    expect(equal.some((f) => f.includes('PATH do seu usuário'))).toBe(false)
    expect(equal.some((f) => f.startsWith(WARNING_PREFIX) && f.includes('gerenciador de versões'))).toBe(true)
    // The agent's own Node (the installation's node/ folder) gives no warning, not even with the profile named like a version manager.
    const profileRollback = agentPaths('win', join(tmp(), 'volta'))
    const own = configure({ ...base, c: profileRollback, node: join(profileRollback.node, 'node.exe'), run: noRun })
    expect(own.some((f) => f.startsWith(WARNING_PREFIX))).toBe(false)
    // In the same profile, a Node from outside the installation still warns.
    const fromOutside = configure({ ...base, c: profileRollback, node: join(profileRollback.home, 'bin', 'node.exe'), run: noRun })
    expect(fromOutside.some((f) => f.startsWith(WARNING_PREFIX) && f.includes('gerenciador de versões'))).toBe(true)
  })

  it('managerNode recognizes nvm, fnm, volta, mise, asdf and the Windows nvm link; a similar name does not count', () => {
    const same = (p: string) => p
    const yes = ['C:\\Users\\a\\AppData\\Roaming\\nvm\\v22.18.0\\node.exe', 'C:\\Users\\a\\AppData\\Local\\mise\\installs\\node\\24\\node.exe', 'C:\\Users\\a\\AppData\\Local\\mise\\shims\\node.exe', '/home/a/.nvm/versions/node/v24.1.0/bin/node', '/home/a/.local/share/mise/installs/node/24/bin/node', '/home/a/.volta/bin/node', '/run/user/1000/fnm_multishells/123/bin/node', '/home/a/.asdf/shims/node', '/home/a/.nvs/node/24.1.0/x64/bin/node', 'C:\\Users\\a\\AppData\\Local\\nvs\\node\\24.1.0\\x64\\node.exe']
    const notMatching = ['C:\\Program Files\\nodejs\\node.exe', '/usr/bin/node', '/home/voltaire/bin/node', 'C:\\Users\\nvmaria\\node.exe', '/opt/hostedtoolcache/node/24.1.0/x64/bin/node']
    for (const p of yes) expect(managerNode(p, same), p).toBe(true)
    for (const p of notMatching) expect(managerNode(p, same), p).toBe(false)
    expect(managerNode('C:\\Program Files\\nodejs\\node.exe', () => 'C:\\Users\\a\\AppData\\Roaming\\nvm\\v22.18.0\\node.exe')).toBe(true)
    const noFile = () => {
      throw new Error('ENOENT')
    }
    expect(managerNode('/x/node', noFile)).toBe(false)
  })

  it('remove: a failing PowerShell does not delete the folders and says what was left', () => {
    const c = agentPaths('win', tmp())
    mkdirSync(join(c.agent, 'versions'), { recursive: true })
    mkdirSync(c.bin, { recursive: true })
    const after: string[][] = []
    const eraseLater = (folders: string[]) => void after.push(folders)
    let error: unknown
    try {
      remove({ os: 'win', c, all: false, eraseLater, run: () => ({ status: 1, stdout: 'PATH\r\nHKCU:\\Software\\Classes\\specialist-agent\r\n', stderr: '' }) })
    } catch (e) {
      error = e
    }
    expect(error).toBeInstanceOf(PartialRemovalError)
    expect((error as Error).message).toContain('PATH, HKCU:\\Software\\Classes\\specialist-agent')
    // The message says the folders stay in place, and they really do.
    expect((error as Error).message).toContain('As pastas do agente continuam no lugar: rode o uninstall de novo.')
    expect((error as Error).message).not.toContain('.leaving')
    expect(existsSync(join(c.agent, 'versions'))).toBe(true)
    expect(existsSync(c.agent + '.leaving')).toBe(false)
    expect(existsSync(c.bin)).toBe(true)
    // PowerShell that did not even finish (timeout or did not open): also stops.
    expect(() => remove({ os: 'win', c, all: false, eraseLater, run: () => ({ status: -1, stdout: '', stderr: '' }) })).toThrow(/PowerShell não terminou/)
    expect(existsSync(join(c.agent, 'versions'))).toBe(true)
    // No folder went to the delete-later queue (bin and node go away through it, about 2 seconds later).
    expect(after).toEqual([])
  })

  it('remove: the rename is only a probe; the agent folder is in place while PowerShell runs', () => {
    const c = agentPaths('win', tmp())
    const leaving = c.agent + '.leaving'
    mkdirSync(join(c.agent, 'versions'), { recursive: true })
    const renames: string[][] = []
    const seen: boolean[][] = []
    const run = () => {
      // Whoever interrupts the command here (Ctrl+C, closed window) keeps the whole folder, under the right name.
      seen.push([existsSync(join(c.agent, 'versions')), existsSync(leaving)])
      return noRun()
    }
    remove({ os: 'win', c, all: false, run, eraseLater: () => undefined, rename: (from, to) => (renames.push([from, to]), renameSync(from, to)) })
    expect(renames).toEqual([[c.agent, leaving], [leaving, c.agent]])
    expect(seen).toEqual([[true, false]])
    expect(existsSync(c.agent)).toBe(false)
    expect(existsSync(leaving)).toBe(false)
  })

  it('remove: if undoing the probe fails, the error says where the folder was left and how to retry; the next time restores the folder', () => {
    const c = agentPaths('win', tmp())
    const leaving = c.agent + '.leaving'
    mkdirSync(join(c.agent, 'versions'), { recursive: true })
    writeFileSync(join(c.agent, 'start.mjs'), LOADER)
    const calls: string[] = []
    const after: string[][] = []
    const eraseLater = (folders: string[]) => void after.push(folders)
    let renames = 0
    const forwardOnly = (from: string, to: string) => {
      if (++renames > 1) throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' })
      renameSync(from, to)
    }
    let error: unknown
    try {
      remove({ os: 'win', c, all: false, eraseLater, run: (cmd) => (calls.push(cmd), noRun()), rename: forwardOnly, wait: () => undefined })
    } catch (e) {
      error = e
    }
    // Nothing went away: it is not a partial removal. The message does not say the folder is in place, because it is not.
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(PartialRemovalError)
    expect((error as Error).message).toContain(leaving)
    // Whoever installed from the site has no npx: the first way out is the loader left in agent.leaving, with the Node in use.
    const byFolder = retryRemovalLine(process.execPath, join(leaving, 'start.mjs'), false).linha
    expect((error as Error).message).toContain(byFolder)
    expect((error as Error).message.indexOf(byFolder)).toBeLessThan((error as Error).message.indexOf('npx specialist-agent agent uninstall'))
    expect((error as Error).message).toContain('npx specialist-agent agent uninstall')
    expect((error as Error).message).not.toContain('continuam no lugar')
    expect(calls).toEqual([])
    expect(after).toEqual([])
    expect(existsSync(c.agent)).toBe(false)
    expect(existsSync(join(leaving, 'versions'))).toBe(true)
    // Again, with the folder still in agent.leaving: unable to put it back, stops before everything and says where it is.
    const stuck = () => {
      throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })
    }
    let other: unknown
    try {
      remove({ os: 'win', c, all: true, eraseLater, run: (cmd) => (calls.push(cmd), noRun()), rename: stuck, wait: () => undefined })
    } catch (e) {
      other = e
    }
    expect((other as Error).message).toMatch(/agent\.leaving[\s\S]*npx specialist-agent agent uninstall --all-data/)
    // Whoever asked for --all-data repeats with --all-data.
    expect((other as Error).message).toContain(retryRemovalLine(process.execPath, join(leaving, 'start.mjs'), true).linha)
    expect(calls).toEqual([])
    // Without the loader in the exit folder, the message does not promise what does not open: only npx remains.
    rmSync(join(leaving, 'start.mjs'))
    expect(() => remove({ os: 'win', c, all: false, eraseLater, run: noRun, rename: stuck, wait: () => undefined })).toThrow(/rode: npx specialist-agent agent uninstall$/)
    writeFileSync(join(leaving, 'start.mjs'), LOADER)
    // Put back under the right name, the removal continues; with PowerShell failing, the folder really is in place.
    expect(() => remove({ os: 'win', c, all: false, eraseLater, run: () => ({ status: 1, stdout: 'PATH\r\n', stderr: '' }) })).toThrow(/As pastas do agente continuam no lugar/)
    expect(existsSync(join(c.agent, 'versions'))).toBe(true)
    expect(existsSync(leaving)).toBe(false)
    expect(after).toEqual([])
    // Interrupted again in the middle of the proof and repeated with everything fine: everything goes away.
    renameSync(c.agent, leaving)
    remove({ os: 'win', c, all: false, eraseLater, run: noRun })
    expect(existsSync(c.agent)).toBe(false)
    expect(existsSync(leaving)).toBe(false)
    expect(after).toEqual([[c.bin, c.node]])
  })

  it('the line to retry remove only carries quotes when the path needs them, and then they are cmd quotes', () => {
    const node = 'C:\\Users\\João\\.specialist-agent\\node\\node.exe'
    const loader = 'C:\\Users\\João\\.specialist-agent\\agent.leaving\\start.mjs'
    expect(retryRemovalLine(node, loader, false)).toEqual({ linha: `${node} ${loader} agent uninstall`, soCmd: false })
    expect(retryRemovalLine(node, loader, true).linha).toBe(`${node} ${loader} agent uninstall --all-data`)
    // Space, & or parentheses: with quotes cmd opens it; PowerShell would read the line as a string, not as a command.
    for (const folder of ['C:\\Program Files\\nodejs', 'C:\\Tom & Ana', 'C:\\Node (x86)', "C:\\D'Ávila", 'C:\\a$b']) {
      const n = folder + '\\node.exe'
      expect(retryRemovalLine(n, loader, false), folder).toEqual({ linha: `"${n}" "${loader}" agent uninstall`, soCmd: true })
    }
    expect(retryRemovalLine(node, 'C:\\Users\\João Sá\\.specialist-agent\\agent.leaving\\start.mjs', false).soCmd).toBe(true)
  })

  // The real remove does not run here: the installed version is fake and only does what it does right at the start (puts the folder back).
  it.skipIf(outsideWindows)('the retry line opens the loader from inside agent.leaving, in the real cmd and PowerShell, and the folder comes back', () => {
    for (const name of ['perfil', 'João & Sá']) {
      const c = agentPaths('win', join(realpathSync.native(tmp()), name))
      const leaving = c.agent + '.leaving'
      const dist = join(c.versions, '9.9.9', 'dist')
      mkdirSync(dist, { recursive: true })
      writeFileSync(c.launcher, LOADER)
      writeFileSync(c.current, JSON.stringify({ version: '9.9.9' }) + '\n')
      writeFileSync(
        join(dist, 'specialist-agent.mjs'),
        [
          "import { renameSync, writeFileSync } from 'node:fs'",
          "import { dirname, join } from 'node:path'",
          "import { fileURLToPath } from 'node:url'",
          "const saindo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')",
          "const agente = saindo.replace(/\\.leaving$/, '')",
          'renameSync(saindo, agente)',
          "writeFileSync(join(agente, 'chegou.json'), JSON.stringify(process.argv.slice(2)))",
          '',
        ].join('\n'),
      )
      let renames = 0
      const forwardOnly = (from: string, to: string) => {
        if (++renames > 1) throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' })
        renameSync(from, to)
      }
      let error: unknown
      try {
        remove({ os: 'win', c, all: false, eraseLater: () => undefined, run: noRun, rename: forwardOnly, wait: () => undefined })
      } catch (e) {
        error = e
      }
      const { linha, soCmd } = retryRemovalLine(process.execPath, join(leaving, 'start.mjs'), false)
      expect((error as Error).message, name).toContain(linha)
      expect((error as Error).message.includes('Prompt de Comando'), name).toBe(soCmd)
      if (name !== 'perfil') expect(soCmd, name).toBe(true)
      const arrived = join(c.agent, 'chegou.json')
      const check = (where: string, r: { status: number | null; stderr: string }) => {
        expect(r.status, `${name}, ${where}: ${r.stderr}`).toBe(0)
        expect(JSON.parse(readFileSync(arrived, 'utf8')), `${name}, ${where}`).toEqual(['agent', 'uninstall'])
        expect(existsSync(leaving), `${name}, ${where}`).toBe(false)
      }
      expect(existsSync(c.agent)).toBe(false)
      check('cmd', spawnSync('cmd.exe', ['/d', '/s', '/c', `"${linha}"`], { encoding: 'utf8', windowsVerbatimArguments: true, windowsHide: true, timeout: 30000 }))
      // Without quotes, the same line works in PowerShell; with quotes, the message says to use cmd.
      if (!soCmd) {
        rmSync(arrived)
        renameSync(c.agent, leaving)
        check('PowerShell', rawPs([linha]))
      }
    }
  }, 60000)

  it('remove: a leftover from an old removal (agent.leaving next to agente) goes before the probe', () => {
    const c = agentPaths('win', tmp())
    const leaving = c.agent + '.leaving'
    mkdirSync(join(c.agent, 'versions'), { recursive: true })
    mkdirSync(join(leaving, 'versions', '3.1.0'), { recursive: true })
    remove({ os: 'win', c, all: false, run: noRun, eraseLater: () => undefined })
    expect(existsSync(c.agent)).toBe(false)
    expect(existsSync(leaving)).toBe(false)
  })

  it('remove: an agent folder in use stops before removing anything', () => {
    const c = agentPaths('win', tmp())
    mkdirSync(c.agent, { recursive: true })
    const calls: string[] = []
    const waits: number[] = []
    let attempts = 0
    const inUse = () => {
      attempts++
      throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })
    }
    const after: string[][] = []
    expect(() => remove({ os: 'win', c, all: false, run: (cmd) => (calls.push(cmd), noRun()), rename: inUse, wait: (ms) => void waits.push(ms), eraseLater: (folders) => void after.push(folders) })).toThrow(/em uso \(EBUSY\)/)
    // Keeps trying for about 4 seconds before giving up: the antivirus releases the file soon.
    expect(attempts).toBe(8)
    expect(waits).toEqual([100, 200, 400, 800, 800, 800, 800])
    expect(calls).toEqual([])
    expect(after).toEqual([])
    expect(existsSync(c.agent)).toBe(true)
  })

  it('remove: a file locked only for a moment does not block the removal; an error that is not a locked file does not retry', () => {
    const c = agentPaths('win', tmp())
    mkdirSync(join(c.agent, 'versions'), { recursive: true })
    let attempts = 0
    const stuckTwice = (from: string, to: string) => {
      if (++attempts <= 2) throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' })
      renameSync(from, to)
    }
    remove({ os: 'win', c, all: false, run: noRun, rename: stuckTwice, wait: () => undefined, eraseLater: () => undefined })
    // Three attempts on the way into the proof and one on the way back.
    expect(attempts).toBe(4)
    expect(existsSync(c.agent)).toBe(false)
    let others = 0
    const noFolder = () => {
      others++
      throw Object.assign(new Error('ENOENT: no such file or directory'), { code: 'ENOENT' })
    }
    expect(() => renamePatiently('a', 'b', noFolder, () => undefined)).toThrow(/ENOENT/)
    expect(others).toBe(1)
  })

  it('remove: when all goes well, the agent folder goes at once and the others are left for later (bin and node; with --all-data, the root)', () => {
    const c = agentPaths('win', tmp())
    mkdirSync(join(c.agent, 'versions', '3.2.0'), { recursive: true })
    const after: string[][] = []
    const eraseLater = (folders: string[]) => void after.push(folders)
    const done = remove({ os: 'win', c, all: false, run: noRun, eraseLater })
    expect(existsSync(c.agent)).toBe(false)
    expect(existsSync(c.agent + '.leaving')).toBe(false)
    expect(done.join(' ')).toContain('atalhos')
    expect(done.some((f) => f.startsWith(WARNING_PREFIX))).toBe(false)
    expect(after).toEqual([[c.bin, c.node]])
    const all = agentPaths('win', tmp())
    mkdirSync(join(all.agent, 'versions', '3.2.0'), { recursive: true })
    remove({ os: 'win', c: all, all: true, run: noRun, eraseLater })
    expect(existsSync(all.agent)).toBe(false)
    expect(after).toEqual([[c.bin, c.node], [all.root]])
  })

  it('remove: an agent folder that cannot be deleted at once is left for later with the others, and the command warns', () => {
    const c = agentPaths('win', tmp())
    mkdirSync(join(c.agent, 'versions', '3.2.0'), { recursive: true })
    const after: string[][] = []
    const stuck = () => {
      throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })
    }
    const done = remove({ os: 'win', c, all: false, run: noRun, erase: stuck, eraseLater: (folders) => void after.push(folders) })
    expect(after).toEqual([[c.bin, c.node, c.agent]])
    expect(existsSync(c.agent)).toBe(true)
    expect(done.some((f) => f.startsWith(WARNING_PREFIX) && f.includes(c.agent))).toBe(true)
  })
})

describe('copy the package to the home folder', () => {
  // On Windows, with Node 22.18 or 24.3, fs.cpSync crashes the process on this path: with it, this test does not even finish.
  it('works with an accent and a space in the path', () => {
    const home = join(tmp(), 'João Sá')
    const c = agentPaths('win', home)
    const pkg = join(home, 'npx', 'package')
    mkdirSync(join(pkg, 'dist', 'interface', 'assets'), { recursive: true })
    writeFileSync(join(pkg, 'dist', 'specialist-agent.mjs'), 'export {}')
    writeFileSync(join(pkg, 'dist', 'interface', 'assets', 'a.js'), 'x')
    writeFileSync(join(pkg, 'package.json'), '{"version":"3.2.0"}')
    const destination = copyPackage(pkg, c, '3.2.0')
    expect(destination).toBe(join(c.versions, '3.2.0'))
    expect(readFileSync(join(destination, 'dist', 'interface', 'assets', 'a.js'), 'utf8')).toBe('x')
    expect(readFileSync(join(destination, 'dist', 'specialist-agent.mjs'), 'utf8')).toBe('export {}')
    expect(readFileSync(join(destination, 'package.json'), 'utf8')).toBe('{"version":"3.2.0"}')
  })
})

describe('install, configure and remove (Linux, fake folder)', () => {
  it('copies the package, points the loader, creates the shortcut and autostart, and removes without touching what was installed', () => {
    const home = tmp()
    const c = agentPaths('linux', home)
    const pkg = join(tmp(), 'package')
    mkdirSync(join(pkg, 'dist', 'icons'), { recursive: true })
    writeFileSync(join(pkg, 'dist', 'specialist-agent.mjs'), 'export {}')
    writeFileSync(join(pkg, 'dist', 'icons', 'icon.png'), 'png')
    writeFileSync(join(pkg, 'package.json'), '{"version":"3.2.0"}')
    const destination = copyPackage(pkg, c, '3.2.0')
    expect(folderVersion(join(destination, 'dist'), c)).toBe('3.2.0')
    expect(folderVersion(join(pkg, 'dist'), c)).toBeNull()
    markVersion(c, '3.1.0')
    markVersion(c, '3.2.0')
    expect(JSON.parse(readFileSync(c.current, 'utf8'))).toEqual({ version: '3.2.0', previous: '3.1.0' })
    expect(readFileSync(c.launcher, 'utf8')).toBe(LOADER)
    const calls: string[] = []
    const done = configure({ os: 'linux', c, node: '/usr/bin/node', version: '3.2.0', distDir: join(destination, 'dist'), autoStart: true, desktop: false, run: (cmd) => (calls.push(cmd), { status: 0, stdout: '', stderr: '' }) })
    expect(done.join(' ')).toContain('menu de aplicativos')
    expect(existsSync(join(home, '.local', 'share', 'applications', 'specialist-agent.desktop'))).toBe(true)
    expect(existsSync(join(home, '.config', 'autostart', 'specialist-agent-agente.desktop'))).toBe(true)
    expect(readFileSync(c.command, 'utf8')).toContain(c.launcher)
    // Windows does not keep the execute bit: chmod only applies on Mac and Linux.
    if (process.platform !== 'win32') expect(statSync(c.command).mode & 0o111).toBeTruthy()
    expect(readFileSync(join(c.agent, 'icon.png'), 'utf8')).toBe('png')
    writeFileSync(join(c.root, 'app-settings.json'), '{}')
    remove({ os: 'linux', c, all: false, run: () => ({ status: 0, stdout: '', stderr: '' }) })
    expect(existsSync(c.agent)).toBe(false)
    expect(existsSync(c.command)).toBe(false)
    expect(existsSync(join(home, '.config', 'autostart', 'specialist-agent-agente.desktop'))).toBe(false)
    expect(existsSync(join(c.root, 'app-settings.json'))).toBe(true)
    remove({ os: 'linux', c, all: true, run: () => ({ status: 0, stdout: '', stderr: '' }) })
    expect(existsSync(c.root)).toBe(false)
  })
})

describe('terminal command from another source (Linux, fake folder)', () => {
  const noRun = () => ({ status: 0, stdout: '', stderr: '' })
  const base = () => {
    const home = tmp()
    const c = agentPaths('linux', home)
    mkdirSync(dirname(c.command), { recursive: true })
    return { home, c }
  }
  const cfg = (c: ReturnType<typeof agentPaths>) => configure({ os: 'linux', c, node: '/usr/bin/node', version: '3.2.0', distDir: join(c.agent, 'x'), autoStart: false, desktop: false, run: noRun })

  it('does not rewrite a file that is not the agent\'s, and remove does not delete it', () => {
    const { c } = base()
    writeFileSync(c.command, '#!/bin/sh\necho npm\n')
    const done = cfg(c)
    expect(readFileSync(c.command, 'utf8')).toBe('#!/bin/sh\necho npm\n')
    expect(done.join(' ')).toContain('não foi criado')
    expect(done.some((f) => f.startsWith(WARNING_PREFIX))).toBe(true)
    const rem = remove({ os: 'linux', c, all: false, run: noRun })
    expect(rem.some((f) => f.startsWith(WARNING_PREFIX) && f.includes('ficou no lugar'))).toBe(true)
    expect(readFileSync(c.command, 'utf8')).toBe('#!/bin/sh\necho npm\n')
  })

  it('does not follow a symbolic link: the target stays as it was and the link is not deleted', () => {
    const { c } = base()
    const target = join(tmp(), 'bin-do-npm')
    writeFileSync(target, 'npm-original')
    try {
      symlinkSync(target, c.command)
    } catch {
      return // Windows without link permission: CI's Linux and Mac cover it
    }
    cfg(c)
    expect(readFileSync(target, 'utf8')).toBe('npm-original')
    remove({ os: 'linux', c, all: false, run: noRun })
    expect(lstatSync(c.command).isSymbolicLink()).toBe(true)
  })

  it('a link to a copy of its own command is still not its own: remove leaves the link', () => {
    const { c } = base()
    cfg(c)
    const copy = join(tmp(), 'copy-of-command')
    writeFileSync(copy, readFileSync(c.command, 'utf8'))
    rmSync(c.command)
    try {
      symlinkSync(copy, c.command)
    } catch {
      return // Windows without link permission: CI's Linux and Mac cover it
    }
    remove({ os: 'linux', c, all: false, run: noRun })
    expect(lstatSync(c.command).isSymbolicLink()).toBe(true)
  })

  it('rewrites its own command (a new installation over the old one)', () => {
    const { c } = base()
    cfg(c)
    const second = cfg(c)
    expect(second.join(' ')).not.toContain('não foi criado')
    expect(second.some((f) => f.startsWith(WARNING_PREFIX))).toBe(false)
    expect(readFileSync(c.command, 'utf8')).toContain(c.launcher)
  })
})

describe('remove --all-data does not delete what the user stashed (R3)', () => {
  const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
  const noRun = () => ({ status: 0, stdout: '', stderr: '' })
  const fakeHome = () => {
    const home = tmp()
    const c = agentPaths('linux', home)
    mkdirSync(c.agent, { recursive: true })
    writeFileSync(join(c.root, 'app-settings.json'), '{}')
    return { home, c }
  }
  const stored = (c: ReturnType<typeof agentPaths>) => {
    mkdirSync(join(c.root, 'library'), { recursive: true })
    writeFileSync(join(c.root, 'library', 'manifest.json'), JSON.stringify({ version: 1, stored: [{ id: 'a' }, { id: 'b' }], created: [], profiles: {} }))
  }
  const disabledSkill = (c: ReturnType<typeof agentPaths>) => mkdirSync(join(c.root, 'disabled', 'skills', 'minha'), { recursive: true })
  const disabledMcp = (c: ReturnType<typeof agentPaths>) => {
    mkdirSync(join(c.root, 'disabled'), { recursive: true })
    writeFileSync(join(c.root, 'disabled', 'mcp.json'), JSON.stringify({ supabase: {}, figma: {} }))
  }
  const command = (home: string, ...args: string[]) => spawnSync(process.execPath, [MAIN, 'agent', ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', SA_HOME: home, HOME: home, USERPROFILE: home }, timeout: 60000 })

  it('counts what is stashed and what is disabled; an unreadable file counts as full', () => {
    const { c } = fakeHome()
    expect(storedItems(c)).toEqual({ stored: 0, disabled: 0, settings: 0, filters: 0, unreadable: [], others: [] })
    stored(c)
    disabledSkill(c)
    disabledMcp(c)
    expect(storedItems(c)).toEqual({ stored: 2, disabled: 3, settings: 0, filters: 0, unreadable: [], others: [] })
    writeFileSync(join(c.root, 'library', 'manifest.json'), '{ // x\n}')
    writeFileSync(join(c.root, 'disabled', 'mcp.json'), '{"a":{},}')
    const r = storedItems(c)
    expect(r.unreadable).toEqual([join(c.root, 'library', 'manifest.json'), join(c.root, 'disabled', 'mcp.json')])
    expect(r.disabled).toBe(1)
  })

  it('with a stashed or disabled item, --all-data exits with 1 and nothing disappears, and the message says what to do', () => {
    for (const build of [[stored], [disabledSkill], [disabledMcp], [stored, disabledSkill, disabledMcp]]) {
      const { home, c } = fakeHome()
      for (const m of build) m(c)
      const r = command(home, 'uninstall', '--all-data')
      expect(r.status).toBe(1)
      const output = r.stdout + r.stderr
      if (build.includes(stored)) expect(output).toContain('library return --all')
      else expect(output).not.toContain('library return')
      if (build.includes(disabledSkill) || build.includes(disabledMcp)) expect(output).toContain('ligue na janela')
      else expect(output).not.toContain('ligue na janela')
      expect(output).toMatch(/\d+ (item|itens)/)
      expect(existsSync(join(c.root, 'app-settings.json'))).toBe(true)
      expect(existsSync(c.agent)).toBe(true)
      expect(() => remove({ os: 'linux', c, all: true, run: noRun })).toThrow(/Não apaguei nada/)
      expect(existsSync(c.root)).toBe(true)
    }
    // Four terminal starts: on Windows each one takes a few seconds.
  }, 60000)

  it('hooks and rules switched off in the window refuse --all-data: the stash is their only copy; an unreadable stash counts as full', () => {
    // Each case on its own fake home, with the stash written once.
    const withStash = (text: string) => {
      const { c } = fakeHome()
      const stash = join(c.root, 'saved-settings.json')
      writeFileSync(stash, text)
      return { c, stash, text }
    }
    const two = withStash(JSON.stringify({ version: 1, stashed: [{ id: 'a' }, { id: 'b' }] }))
    expect(storedItems(two.c)).toMatchObject({ settings: 2, unreadable: [] })
    expect(() => remove({ os: 'linux', c: two.c, all: true, run: noRun })).toThrow(/2 hooks ou regras do Claude Code desligados.*ligue na janela/)
    expect(readFileSync(two.stash, 'utf8')).toBe(two.text)
    const other = withStash('{"version":2}')
    expect(storedItems(other.c)).toMatchObject({ settings: 0, unreadable: [other.stash] })
    const broken = withStash('{ not json')
    expect(storedItems(broken.c).unreadable).toEqual([broken.stash])
    expect(() => remove({ os: 'linux', c: broken.c, all: true, run: noRun })).toThrow(/Não apaguei nada/)
    expect(readFileSync(broken.stash, 'utf8')).toBe(broken.text)
    // An empty stash (everything switched back on) does not hold anything back.
    expect(storedItems(withStash(JSON.stringify({ version: 1, stashed: [] })).c)).toMatchObject({ settings: 0, unreadable: [] })
  })
  it('an unreadable manifest or disabled/mcp.json also refuses', () => {
    const { home, c } = fakeHome()
    mkdirSync(join(c.root, 'library'), { recursive: true })
    writeFileSync(join(c.root, 'library', 'manifest.json'), '{"version":2}')
    const r = command(home, 'uninstall', '--all-data')
    expect(r.status).toBe(1)
    expect(r.stdout + r.stderr).toContain('manifest.json')
    expect(existsSync(c.agent)).toBe(true)
  }, 30000)

  it('without --all-data, remove does not look at what was stashed; with no item, --all-data deletes the whole folder', () => {
    const { c } = fakeHome()
    stored(c)
    disabledMcp(c)
    remove({ os: 'linux', c, all: false, run: noRun })
    expect(existsSync(join(c.root, 'library', 'manifest.json'))).toBe(true)
    expect(existsSync(join(c.root, 'disabled', 'mcp.json'))).toBe(true)
    const clean = fakeHome()
    remove({ os: 'linux', c: clean.c, all: true, run: noRun })
    expect(existsSync(clean.c.root)).toBe(false)
  })
})

describe('remove --all-data: other data and the connector (#124)', () => {
  const noRun = () => ({ status: 0, stdout: '', stderr: '' })
  type C = ReturnType<typeof agentPaths>
  const fakeHome = () => {
    const home = tmp()
    const c = agentPaths('linux', home)
    mkdirSync(c.agent, { recursive: true })
    return { home, c }
  }

  it('profiles.json, trash/, removed/ and account/ with content refuse and nothing disappears; an empty folder does not count', () => {
    const setups: Array<(c: C) => void> = [
      (c) => writeFileSync(join(c.root, 'profiles.json'), '{}'),
      (c) => (mkdirSync(join(c.root, 'trash'), { recursive: true }), writeFileSync(join(c.root, 'trash', 'x'), '1')),
      // The only copy of a connector the person removed.
      (c) => mkdirSync(join(c.root, 'removed', 'claude', 'mcp'), { recursive: true }),
      (c) => (mkdirSync(join(c.root, 'account'), { recursive: true }), writeFileSync(join(c.root, 'account', 'account.json'), '{}')),
    ]
    for (const build of setups) {
      const { c } = fakeHome()
      build(c)
      expect(() => remove({ os: 'linux', c, all: true, run: noRun })).toThrow(/Também guardam dados seus/)
      expect(existsSync(c.agent)).toBe(true)
    }
    const empty = fakeHome()
    mkdirSync(join(empty.c.root, 'trash'), { recursive: true })
    expect(storedItems(empty.c).others).toEqual([])
  })

  it('--all-data removes the connector and the router skill from the AIs, even with an active profile and nothing stashed', () => {
    const { home, c } = fakeHome()
    const ctl = createContextController({ home, project: null, env: {}, os: 'linux', catalog: null })
    ctl.ensureRouter('cursor')
    const mcp = join(home, '.cursor', 'mcp.json')
    expect(JSON.parse(readFileSync(mcp, 'utf8')).mcpServers['specialist-agent']).toBeDefined()
    ctl.library.setProfile('cursor', { active: 'dev', before: [], at: '2026-01-01T00:00:00.000Z' })
    const done = remove({ os: 'linux', c, all: true, run: noRun })
    expect(existsSync(c.root)).toBe(false)
    expect(existsSync(mcp) ? JSON.parse(readFileSync(mcp, 'utf8')).mcpServers?.['specialist-agent'] : undefined).toBeUndefined()
    expect(done.join(' ')).toContain('cursor: tirei')
  })

  it('an unreadable file in any AI stops everything before removing the connector from another', () => {
    const { home, c } = fakeHome()
    const ctl = createContextController({ home, project: null, env: {}, os: 'linux', catalog: null })
    ctl.ensureRouter('claude')
    ctl.ensureRouter('cursor')
    const claudeJson = join(home, '.claude.json')
    const before = existsSync(claudeJson) ? readFileSync(claudeJson, 'utf8') : null
    writeFileSync(join(home, '.cursor', 'mcp.json'), '{ quebrado')
    const manifest = readFileSync(join(c.root, 'library', 'manifest.json'), 'utf8')
    expect(() => remove({ os: 'linux', c, all: true, run: noRun })).toThrow()
    expect(existsSync(c.root)).toBe(true)
    expect(readFileSync(join(c.root, 'library', 'manifest.json'), 'utf8')).toBe(manifest)
    if (before !== null) expect(readFileSync(claudeJson, 'utf8')).toBe(before)
  })

  it('the refusal only cites what exists', () => {
    const { c } = fakeHome()
    writeFileSync(join(c.root, 'profiles.json'), '{}')
    let msg = ''
    try { remove({ os: 'linux', c, all: true, run: noRun }) } catch (e) { msg = (e as Error).message }
    expect(msg).toContain('profiles.json')
    expect(msg).not.toContain('library return')
    expect(msg).not.toContain('ligue na janela')
  })

  it('uninstall without --all-data says where the router stays, and nothing when there is none', () => {
    const { home, c } = fakeHome()
    expect(routerStays(c, 'linux')).toBeNull()
    createContextController({ home, project: null, env: {}, os: 'linux', catalog: null }).ensureRouter('cursor')
    remove({ os: 'linux', c, all: false, run: noRun })
    expect(routerStays(c, 'linux')).toMatch(/specialist-router.*: Cursor\. .*npx specialist-agent agent uninstall --all-data$/)
    expect(JSON.parse(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8')).mcpServers['specialist-agent']).toBeDefined()
  })
})

describe('loader: rolls back to the previous one and marks the bad version', () => {
  const build = (newVersion: string, current: object) => {
    const dir = tmp()
    for (const [v, code] of [['3.2.0', "console.log('SUBIU 3.2.0')"], ['3.3.0', newVersion]]) {
      mkdirSync(join(dir, 'versions', v, 'dist'), { recursive: true })
      writeFileSync(join(dir, 'versions', v, 'dist', 'specialist-agent.mjs'), code)
    }
    writeFileSync(join(dir, 'start.mjs'), LOADER)
    writeFileSync(join(dir, 'current.json'), JSON.stringify(current))
    const run = (env: Record<string, string> = {}) => spawnSync(process.execPath, [join(dir, 'start.mjs')], { encoding: 'utf8', env: { ...process.env, SA_PROOF: '', ...env } })
    return { dir, run, currentJson: () => JSON.parse(readFileSync(join(dir, 'current.json'), 'utf8')) }
  }

  it('exception while loading: rolls back and records the bad one', () => {
    const m = build("throw new Error('quebrou')", { version: '3.3.0', previous: '3.2.0', proof: 0 })
    const r = m.run()
    expect(r.stdout).toContain('SUBIU 3.2.0')
    expect(m.currentJson()).toEqual({ version: '3.2.0', failed: ['3.3.0'] })
  })

  it('started but never confirmed: the second start rolls back and records the bad one', () => {
    const m = build("console.log('SUBIU 3.3.0')", { version: '3.3.0', previous: '3.2.0', proof: 0 })
    expect(m.run({ SA_PROOF: '1' }).stdout).toContain('SUBIU 3.3.0')
    expect(m.currentJson().proof).toBe(1)
    // within the 2 minutes, another pass (command, MCP) does not yet condemn the version
    expect(m.run().stdout).toContain('SUBIU 3.3.0')
    expect(m.currentJson().version).toBe('3.3.0')
    // after the 2 minutes without confirming, the next start goes back
    writeFileSync(join(m.dir, 'current.json'), JSON.stringify({ ...m.currentJson(), proofAt: Date.now() - 300e3 }))
    const r = m.run()
    expect(r.stdout).toContain('SUBIU 3.2.0')
    expect(m.currentJson()).toEqual({ version: '3.2.0', failed: ['3.3.0'] })
  })

  it('a pass that is not the restart (without SA_PROOF) does not spend the proof nor mark the version as bad', () => {
    const m = build("console.log('SUBIU 3.3.0')", { version: '3.3.0', previous: '3.2.0', proof: 0 })
    m.run()
    m.run()
    expect(m.run().stdout).toContain('SUBIU 3.3.0')
    expect(m.currentJson()).toEqual({ version: '3.3.0', previous: '3.2.0', proof: 0 })
  })

  it('a version without a proof (regular installation) does not roll back', () => {
    const m = build("console.log('SUBIU 3.3.0')", { version: '3.3.0', previous: '3.2.0' })
    m.run()
    expect(m.run().stdout).toContain('SUBIU 3.3.0')
    expect(m.currentJson()).toEqual({ version: '3.3.0', previous: '3.2.0' })
  })
})
