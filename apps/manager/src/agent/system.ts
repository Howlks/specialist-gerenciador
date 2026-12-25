// What the agent asks of the system: open links and folders, send to the trash, pick a folder
// and open the manager in its own browser window. Nothing here goes through a shell that interprets text.
import { type SpawnOptions, spawn } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import type { OS } from '../shared/types.ts'
import type { Env } from './env.ts'
import { which } from './exec.ts'

export interface System {
  openUrl(url: string): boolean
  openFolder(filePath: string): boolean
  reveal(filePath: string): boolean
  /**
   * true: went to the system trash; text: was kept in the app's own folder, at that path; false: it did not go. With the
   * job cancelled (`signal`), it stops without the app's own folder: the folder stays where it was.
   */
  trash(filePath: string, signal?: AbortSignal): Promise<boolean | string>
  pickFolder(initial: string, title: string): Promise<string | null>
  /** Opens the manager address in an app window (Chrome, Edge or Brave); without them, in the default browser. */
  openWindow(url: string): Promise<boolean>
}

type Spawn = (cmd: string, args: string[], opts: SpawnOptions) => { on(ev: 'error', fn: () => void): unknown; unref(): void }
/** A system program that may take a while (dialog open in front of the user): returns a promise, never blocks the agent. */
export type Run = (cmd: string, args: string[], input?: string) => Promise<{ status: number | null; stdout: string }>

/** The limit of a system program (the trash, the folder dialog): 10 minutes. */
export const PROGRAM_LIMIT = 10 * 60e3

/** Runs the program without blocking the process and returns the code and the output; past the limit, ends it and returns status null. */
export function runProgram(cmd: string, args: string[], input?: string, limit = PROGRAM_LIMIT): Promise<{ status: number | null; stdout: string }> {
  return new Promise((resolve) => {
    let stdout = ''
    let done = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const end = (status: number | null) => {
      if (done) return
      done = true
      if (timer) clearTimeout(timer)
      resolve({ status, stdout })
    }
    let p: ReturnType<typeof spawn>
    try {
      p = spawn(cmd, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    } catch {
      return end(null)
    }
    timer = setTimeout(() => {
      try {
        p.kill()
      } catch {
        // already finished
      }
      end(null)
    }, limit)
    p.stdout?.on('data', (d: Buffer) => (stdout += d.toString('utf8')))
    p.on('error', () => end(null))
    p.on('close', (code) => end(code))
    p.stdin?.on('error', () => undefined)
    p.stdin?.end(input)
  })
}

interface Deps {
  os: OS
  env: Env
  home: string
  /** The app's own folder for when the system trash is not accessible. */
  ownTrash: string
  spawn?: Spawn
  run?: Run
  /**
   * Runs the trash program (PowerShell, `gio`). The agent passes its executor, so a removal's trash belongs to the job and
   * dies with its cancel; without it, the same as `run`.
   */
  trashRun?: Run
  exists?: (p: string) => boolean
  isFolder?: (p: string) => boolean
  find?: (cmd: string) => string | null
}

/** Only web addresses (and the Windows program list, used to uninstall programs). */
export function allowedUrl(url: string, os: OS): string | null {
  try {
    const u = new URL(url)
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.href
    if (os === 'win' && u.href === 'ms-settings:appsfeatures') return u.href
  } catch {
    // invalid address
  }
  return null
}

// PowerShell closes a single-quoted text with the straight quote and also with the four curly ones (U+2018, U+2019, U+201A and U+201B).
const PS_SINGLE_QUOTES = new RegExp(`['${String.fromCharCode(0x2018, 0x2019, 0x201a, 0x201b)}]`, 'g')

/** Single-quoted text in PowerShell. Each single quote inside, straight or curly, is doubled with itself. */
export const psText = (s: string) => "'" + String(s).replace(PS_SINGLE_QUOTES, '$&$&') + "'"

/** PowerShell script without going through the command line parser (UTF-16LE in base64). */
export const psEncoded = (script: string) => Buffer.from(script, 'utf16le').toString('base64')

const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand']

/**
 * Sends to the Windows Recycle Bin only when it keeps the item: without the recycle bin enabled on the disk (network or
 * removable disk, "do not move to the Recycle Bin", a policy that turns it off, a configuration that could not be read) or with the item larger
 * than its size, Windows would delete it for good without asking. In those cases it exits with 3 and nothing is deleted.
 */
export function windowsTrashScript(filePath: string): string {
  return [
    'Add-Type -AssemblyName Microsoft.VisualBasic',
    `$p = ${psText(filePath)}`,
    '$pol = "Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer"',
    'foreach ($r in @("HKCU:\\$pol", "HKLM:\\$pol")) { if ((Get-ItemProperty -LiteralPath $r -Name NoRecycleFiles -ErrorAction SilentlyContinue).NoRecycleFiles -eq 1) { exit 3 } }',
    '$raiz = [IO.Path]::GetPathRoot([IO.Path]::GetFullPath($p))',
    "if ($raiz -notmatch '^[A-Za-z]:\\\\$') { exit 3 }",
    "if (([IO.DriveInfo]::new($raiz)).DriveType -ne 'Fixed') { exit 3 }",
    "$letra = $raiz.Substring(0, 2)",
    '$vol = (Get-CimInstance -ClassName Win32_Volume -Filter "DriveLetter=\'$letra\'" -ErrorAction SilentlyContinue | Select-Object -First 1).DeviceID',
    "$guid = [regex]::Match([string]$vol, '\\{[0-9A-Fa-f-]+\\}').Value",
    "if (-not $guid) { exit 3 }",
    '$cfg = Get-ItemProperty -LiteralPath "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\BitBucket\\Volume\\$guid" -ErrorAction SilentlyContinue',
    'if (-not $cfg -or $cfg.NukeOnDelete -eq 1 -or $null -eq $cfg.MaxCapacity) { exit 3 }',
    'if (Test-Path -LiteralPath $p -PathType Container) { $tam = (Get-ChildItem -LiteralPath $p -Recurse -Force -File -ErrorAction Stop | Measure-Object -Property Length -Sum).Sum } else { $tam = (Get-Item -LiteralPath $p -Force).Length }',
    'if ([int64]$tam -ge [int64]$cfg.MaxCapacity * 1MB) { exit 3 }',
    "if (Test-Path -LiteralPath $p -PathType Container) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($p, 'OnlyErrorDialogs', 'SendToRecycleBin') }",
    "else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin') }",
  ].join('\n')
}

/** Browsers with an app window mode (--app), in each system's order of preference. */
export function appBrowsers(os: OS, env: Env, home: string): { name: string; path: string }[] {
  if (os === 'win') {
    const pf = env.ProgramFiles || 'C:\\Program Files'
    const pf86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
    const local = env.LOCALAPPDATA || join(home, 'AppData', 'Local')
    return [
      ...[pf, pf86, local].map((b) => ({ name: 'chrome', path: join(b, 'Google', 'Chrome', 'Application', 'chrome.exe') })),
      ...[pf86, pf].map((b) => ({ name: 'edge', path: join(b, 'Microsoft', 'Edge', 'Application', 'msedge.exe') })),
      ...[pf, local].map((b) => ({ name: 'brave', path: join(b, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') })),
    ]
  }
  if (os === 'mac') {
    const apps = ['/Applications', join(home, 'Applications')]
    return [
      ['chrome', 'Google Chrome.app/Contents/MacOS/Google Chrome'],
      ['edge', 'Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
      ['brave', 'Brave Browser.app/Contents/MacOS/Brave Browser'],
      ['chromium', 'Chromium.app/Contents/MacOS/Chromium'],
    ].flatMap(([name, rel]) => apps.map((a) => ({ name: name!, path: join(a, rel!) })))
  }
  return ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'].map((c) => ({ name: c, path: c }))
}

/** On Windows, the default browser (ProgId of https). Chrome, Edge and Brave open in an app window. */
export async function windowsDefault(run: Run): Promise<'chrome' | 'edge' | 'brave' | 'outro' | null> {
  const r = await run('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId'])
  if (r.status !== 0) return null
  const id = /ProgId\s+REG_SZ\s+(\S+)/i.exec(r.stdout)?.[1] || ''
  if (/^ChromeHTML/i.test(id)) return 'chrome'
  if (/^MSEdge/i.test(id)) return 'edge'
  if (/^Brave/i.test(id)) return 'brave'
  return 'outro'
}

/**
 * Only renames, never copies: copying dozens of GB would freeze the agent and could fill the system disk. On another
 * disk (EXDEV), the folder goes to `.sa-trash` next to it, on the same disk (name with a dot: out of the list). If the
 * rename fails (folder in use), nothing was touched. Returns where the folder ended up: the system trash does not show it.
 * The terminal removes with it too, so `remove --undo` knows where everything is.
 */
export function moveToOwnTrash(filePath: string, ownTrash: string): string | false {
  const name = `${new Date().toISOString().replace(/[:.]/g, '-')}-${basename(filePath)}`
  for (const folder of [ownTrash, join(dirname(filePath), '.sa-trash')]) {
    try {
      mkdirSync(folder, { recursive: true })
      renameSync(filePath, join(folder, name))
      return join(folder, name)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EXDEV') return false
    }
  }
  return false
}

export function createSystem(d: Deps): System {  const { os } = d
  const exists = d.exists || existsSync
  const isFolder =
    d.isFolder ||
    ((p: string) => {
      try {
        return statSync(p).isDirectory()
      } catch {
        return false
      }
    })
  const sp: Spawn = d.spawn || ((cmd, args, opts) => spawn(cmd, args, opts))
  const run: Run = d.run || runProgram
  const trashRun: Run = d.trashRun || run
  const find = d.find || ((cmd: string) => which(cmd, { os, path: String(d.env.PATH || d.env.Path || '') }))

  function detached(cmd: string, args: string[]) {
    try {
      const p = sp(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true })
      p.on('error', () => undefined)
      p.unref()
      return true
    } catch {
      return false
    }
  }

  function openUrl(url: string) {
    const ok = allowedUrl(url, os)
    if (!ok) return false
    if (os === 'win') return detached('rundll32.exe', ['url.dll,FileProtocolHandler', ok])
    return detached(os === 'mac' ? 'open' : 'xdg-open', [ok])
  }

  function openFolder(filePath: string): boolean {
    if (!filePath || !exists(filePath)) return false
    // A program found on the PATH (ollama.exe) or a Mac app: opening it would run the program. Shows it in the folder.
    if (!isFolder(filePath) || (os === 'mac' && /\.app\/?$/i.test(filePath))) return reveal(filePath)
    if (os === 'win') return detached('explorer.exe', [filePath])
    return detached(os === 'mac' ? 'open' : 'xdg-open', [filePath])
  }

  function reveal(filePath: string): boolean {
    if (!filePath || !exists(filePath)) return false
    if (os === 'win') return detached('explorer.exe', ['/select,' + filePath])
    if (os === 'mac') return detached('open', ['-R', filePath])
    return openFolder(dirname(filePath))
  }

  const moveToOwn = (filePath: string) => moveToOwnTrash(filePath, d.ownTrash)


  async function trash(filePath: string, signal?: AbortSignal): Promise<boolean | string> {
    if (!filePath || !exists(filePath) || signal?.aborted) return false
    if (os === 'win') {
      if ((await trashRun('powershell.exe', [...PS, psEncoded(windowsTrashScript(filePath))])).status === 0 && !exists(filePath)) return true
      // Cancelled while PowerShell was running (the cancel killed it): nothing more is done with the folder.
      if (signal?.aborted) return false
      return moveToOwn(filePath)
    }
    if (os === 'linux' && find('gio') && (await trashRun('gio', ['trash', filePath])).status === 0 && !exists(filePath)) return true
    if (signal?.aborted) return false
    if (os === 'mac') {
      try {
        renameSync(filePath, join(d.home, '.Trash', `${basename(filePath)} ${Date.now()}`))
        return true
      } catch {
        // no access to the Mac trash: goes to the app's own folder
      }
    }
    return moveToOwn(filePath)
  }

  async function pickFolder(initial: string, title: string) {
    if (os === 'win') {
      const script = [
        '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
        'Add-Type -AssemblyName System.Windows.Forms',
        '$dono = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }',
        '$d = New-Object System.Windows.Forms.FolderBrowserDialog',
        `$d.Description = ${psText(title)}`,
        `$d.SelectedPath = ${psText(initial)}`,
        '$d.ShowNewFolderButton = $true',
        "if ($d.ShowDialog($dono) -eq 'OK') { [Console]::Out.Write($d.SelectedPath) }",
      ].join('\n')
      const r = await run('powershell.exe', ['-STA', ...PS, psEncoded(script)])
      return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null
    }
    if (os === 'mac') {
      const local = exists(initial) ? ` default location (POSIX file ${JSON.stringify(initial)})` : ''
      const r = await run('osascript', ['-e', `POSIX path of (choose folder with prompt ${JSON.stringify(title)}${local})`])
      return r.status === 0 && r.stdout.trim() ? r.stdout.trim().replace(/\/$/, '') : null
    }
    if (find('zenity')) {
      const r = await run('zenity', ['--file-selection', '--directory', `--title=${title}`, `--filename=${initial}/`])
      return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null
    }
    if (find('kdialog')) {
      const r = await run('kdialog', ['--getexistingdirectory', initial, '--title', title])
      return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null
    }
    return null
  }

  async function openWindow(url: string): Promise<boolean> {
    const ok = allowedUrl(url, os)
    if (!ok) return false
    const list = appBrowsers(os, d.env, d.home)
    let chosen = list
    if (os === 'win') {
      const defaultValue = await windowsDefault(run)
      // Chrome, Edge or Brave as default: opens in it. Another browser: Edge, which comes with Windows.
      if (defaultValue && defaultValue !== 'outro') chosen = [...list.filter((n) => n.name === defaultValue), ...list.filter((n) => n.name !== defaultValue)]
      else chosen = [...list.filter((n) => n.name === 'edge'), ...list.filter((n) => n.name !== 'edge')]
    }
    for (const n of chosen) {
      const filePath = os === 'linux' ? find(n.path) : exists(n.path) ? n.path : null
      if (filePath && detached(filePath, [`--app=${ok}`, '--window-size=1280,840'])) return true
    }
    return openUrl(ok)
  }

  return { openUrl, openFolder, reveal, trash, pickFolder, openWindow }
}
