// O que o agente pede ao sistema: abrir links e pastas, mandar para a lixeira, escolher uma pasta
// e abrir o gerenciador numa janela própria do navegador. Nada aqui passa por um shell que interprete texto.
import { type SpawnOptions, spawn } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import type { OS } from '../shared/types.ts'
import type { Env } from './env.ts'
import { which } from './exec.ts'

export interface Sistema {
  abrirUrl(url: string): boolean
  abrirPasta(caminho: string): boolean
  revelar(caminho: string): boolean
  /** true: foi para a lixeira do sistema; texto: ficou guardada na pasta própria, nesse caminho; false: não saiu. */
  lixeira(caminho: string): Promise<boolean | string>
  escolherPasta(inicial: string, titulo: string): Promise<string | null>
  /** Abre o endereço do gerenciador em janela de app (Chrome, Edge ou Brave); sem eles, no navegador padrão. */
  abrirJanela(url: string): Promise<boolean>
}

type Spawn = (cmd: string, args: string[], opts: SpawnOptions) => { on(ev: 'error', fn: () => void): unknown; unref(): void }
/** Programa do sistema que pode demorar (diálogo aberto na frente da pessoa): devolve promessa, nunca bloqueia o agente. */
export type Run = (cmd: string, args: string[], input?: string) => Promise<{ status: number | null; stdout: string }>

const LIMITE_PROGRAMA = 10 * 60e3

/** Roda o programa sem travar o processo e devolve o código e a saída; passou do limite, encerra e devolve status null. */
export function rodarPrograma(cmd: string, args: string[], input?: string, limite = LIMITE_PROGRAMA): Promise<{ status: number | null; stdout: string }> {
  return new Promise((resolve) => {
    let stdout = ''
    let feito = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const fim = (status: number | null) => {
      if (feito) return
      feito = true
      if (timer) clearTimeout(timer)
      resolve({ status, stdout })
    }
    let p: ReturnType<typeof spawn>
    try {
      p = spawn(cmd, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    } catch {
      return fim(null)
    }
    timer = setTimeout(() => {
      try {
        p.kill()
      } catch {
        // já terminou
      }
      fim(null)
    }, limite)
    p.stdout?.on('data', (d: Buffer) => (stdout += d.toString('utf8')))
    p.on('error', () => fim(null))
    p.on('close', (code) => fim(code))
    p.stdin?.on('error', () => undefined)
    p.stdin?.end(input)
  })
}

interface Deps {
  os: OS
  env: Env
  home: string
  /** Pasta própria para quando a lixeira do sistema não está acessível. */
  lixeiraPropria: string
  spawn?: Spawn
  run?: Run
  existe?: (p: string) => boolean
  ehPasta?: (p: string) => boolean
  achar?: (cmd: string) => string | null
}

/** Só endereços da web (e a lista de programas do Windows, usada para desinstalar programas). */
export function urlPermitida(url: string, os: OS): string | null {
  try {
    const u = new URL(url)
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.href
    if (os === 'win' && u.href === 'ms-settings:appsfeatures') return u.href
  } catch {
    // endereço inválido
  }
  return null
}

// O PowerShell fecha um texto entre aspas simples com a reta e também com as quatro curvas (U+2018, U+2019, U+201A e U+201B).
const ASPAS_SIMPLES_PS = new RegExp(`['${String.fromCharCode(0x2018, 0x2019, 0x201a, 0x201b)}]`, 'g')

/** Texto entre aspas simples no PowerShell. Cada aspa simples de dentro, reta ou curva, vai dobrada por ela mesma. */
export const psTexto = (s: string) => "'" + String(s).replace(ASPAS_SIMPLES_PS, '$&$&') + "'"

/** Script do PowerShell sem passar pelo parser de linha de comando (UTF-16LE em base64). */
export const psCodificado = (script: string) => Buffer.from(script, 'utf16le').toString('base64')

const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand']

/**
 * Manda para a Lixeira do Windows só quando ela guarda o item: sem a lixeira ligada no disco (disco de rede ou
 * removível, "não mover para a Lixeira", política que desliga, configuração que não deu para ler) ou com o item maior
 * que o tamanho dela, o Windows apagaria de vez sem perguntar. Nesses casos sai com 3 e nada é apagado.
 */
export function scriptLixeiraWindows(caminho: string): string {
  return [
    'Add-Type -AssemblyName Microsoft.VisualBasic',
    `$p = ${psTexto(caminho)}`,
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

/** Navegadores com modo janela de app (--app), na ordem de preferência de cada sistema. */
export function navegadoresApp(os: OS, env: Env, home: string): { nome: string; caminho: string }[] {
  if (os === 'win') {
    const pf = env.ProgramFiles || 'C:\\Program Files'
    const pf86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
    const local = env.LOCALAPPDATA || join(home, 'AppData', 'Local')
    return [
      ...[pf, pf86, local].map((b) => ({ nome: 'chrome', caminho: join(b, 'Google', 'Chrome', 'Application', 'chrome.exe') })),
      ...[pf86, pf].map((b) => ({ nome: 'edge', caminho: join(b, 'Microsoft', 'Edge', 'Application', 'msedge.exe') })),
      ...[pf, local].map((b) => ({ nome: 'brave', caminho: join(b, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe') })),
    ]
  }
  if (os === 'mac') {
    const apps = ['/Applications', join(home, 'Applications')]
    return [
      ['chrome', 'Google Chrome.app/Contents/MacOS/Google Chrome'],
      ['edge', 'Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
      ['brave', 'Brave Browser.app/Contents/MacOS/Brave Browser'],
      ['chromium', 'Chromium.app/Contents/MacOS/Chromium'],
    ].flatMap(([nome, rel]) => apps.map((a) => ({ nome: nome!, caminho: join(a, rel!) })))
  }
  return ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'].map((c) => ({ nome: c, caminho: c }))
}

/** No Windows, o navegador padrão (ProgId do https). Chrome, Edge e Brave abrem em janela de app. */
export async function padraoWindows(run: Run): Promise<'chrome' | 'edge' | 'brave' | 'outro' | null> {
  const r = await run('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId'])
  if (r.status !== 0) return null
  const id = /ProgId\s+REG_SZ\s+(\S+)/i.exec(r.stdout)?.[1] || ''
  if (/^ChromeHTML/i.test(id)) return 'chrome'
  if (/^MSEdge/i.test(id)) return 'edge'
  if (/^Brave/i.test(id)) return 'brave'
  return 'outro'
}

export function criarSistema(d: Deps): Sistema {
  const { os } = d
  const existe = d.existe || existsSync
  const ehPasta =
    d.ehPasta ||
    ((p: string) => {
      try {
        return statSync(p).isDirectory()
      } catch {
        return false
      }
    })
  const sp: Spawn = d.spawn || ((cmd, args, opts) => spawn(cmd, args, opts))
  const run: Run = d.run || rodarPrograma
  const achar = d.achar || ((cmd: string) => which(cmd, { os, path: String(d.env.PATH || d.env.Path || '') }))

  function solto(cmd: string, args: string[]) {
    try {
      const p = sp(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true })
      p.on('error', () => undefined)
      p.unref()
      return true
    } catch {
      return false
    }
  }

  function abrirUrl(url: string) {
    const ok = urlPermitida(url, os)
    if (!ok) return false
    if (os === 'win') return solto('rundll32.exe', ['url.dll,FileProtocolHandler', ok])
    return solto(os === 'mac' ? 'open' : 'xdg-open', [ok])
  }

  function abrirPasta(caminho: string): boolean {
    if (!caminho || !existe(caminho)) return false
    // Programa achado no PATH (ollama.exe) ou app do Mac: abrir rodaria o programa. Mostra ele na pasta.
    if (!ehPasta(caminho) || (os === 'mac' && /\.app\/?$/i.test(caminho))) return revelar(caminho)
    if (os === 'win') return solto('explorer.exe', [caminho])
    return solto(os === 'mac' ? 'open' : 'xdg-open', [caminho])
  }

  function revelar(caminho: string): boolean {
    if (!caminho || !existe(caminho)) return false
    if (os === 'win') return solto('explorer.exe', ['/select,' + caminho])
    if (os === 'mac') return solto('open', ['-R', caminho])
    return abrirPasta(dirname(caminho))
  }

  /**
   * Só troca de nome, nunca copia: copiar dezenas de GB travaria o agente e poderia encher o disco do sistema. Em outro
   * disco (EXDEV), a pasta vai para `.sa-lixeira` ao lado dela, no mesmo disco (nome com ponto: fora da lista). Se a
   * troca falha (pasta em uso), nada foi mexido. Devolve onde a pasta ficou: a lixeira do sistema não a mostra.
   */
  function moverParaPropria(caminho: string): string | false {
    const nome = `${new Date().toISOString().replace(/[:.]/g, '-')}-${basename(caminho)}`
    for (const pasta of [d.lixeiraPropria, join(dirname(caminho), '.sa-lixeira')]) {
      try {
        mkdirSync(pasta, { recursive: true })
        renameSync(caminho, join(pasta, nome))
        return join(pasta, nome)
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EXDEV') return false
      }
    }
    return false
  }

  async function lixeira(caminho: string): Promise<boolean | string> {
    if (!caminho || !existe(caminho)) return false
    if (os === 'win') {
      if ((await run('powershell.exe', [...PS, psCodificado(scriptLixeiraWindows(caminho))])).status === 0 && !existe(caminho)) return true
      return moverParaPropria(caminho)
    }
    if (os === 'linux' && achar('gio') && (await run('gio', ['trash', caminho])).status === 0 && !existe(caminho)) return true
    if (os === 'mac') {
      try {
        renameSync(caminho, join(d.home, '.Trash', `${basename(caminho)} ${Date.now()}`))
        return true
      } catch {
        // sem acesso à lixeira do Mac: vai para a pasta própria
      }
    }
    return moverParaPropria(caminho)
  }

  async function escolherPasta(inicial: string, titulo: string) {
    if (os === 'win') {
      const script = [
        '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
        'Add-Type -AssemblyName System.Windows.Forms',
        '$dono = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }',
        '$d = New-Object System.Windows.Forms.FolderBrowserDialog',
        `$d.Description = ${psTexto(titulo)}`,
        `$d.SelectedPath = ${psTexto(inicial)}`,
        '$d.ShowNewFolderButton = $true',
        "if ($d.ShowDialog($dono) -eq 'OK') { [Console]::Out.Write($d.SelectedPath) }",
      ].join('\n')
      const r = await run('powershell.exe', ['-STA', ...PS, psCodificado(script)])
      return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null
    }
    if (os === 'mac') {
      const local = existe(inicial) ? ` default location (POSIX file ${JSON.stringify(inicial)})` : ''
      const r = await run('osascript', ['-e', `POSIX path of (choose folder with prompt ${JSON.stringify(titulo)}${local})`])
      return r.status === 0 && r.stdout.trim() ? r.stdout.trim().replace(/\/$/, '') : null
    }
    if (achar('zenity')) {
      const r = await run('zenity', ['--file-selection', '--directory', `--title=${titulo}`, `--filename=${inicial}/`])
      return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null
    }
    if (achar('kdialog')) {
      const r = await run('kdialog', ['--getexistingdirectory', inicial, '--title', titulo])
      return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null
    }
    return null
  }

  async function abrirJanela(url: string): Promise<boolean> {
    const ok = urlPermitida(url, os)
    if (!ok) return false
    const lista = navegadoresApp(os, d.env, d.home)
    let escolhidos = lista
    if (os === 'win') {
      const padrao = await padraoWindows(run)
      // Chrome, Edge ou Brave como padrão: abre nele. Outro navegador: o Edge, que vem com o Windows.
      if (padrao && padrao !== 'outro') escolhidos = [...lista.filter((n) => n.nome === padrao), ...lista.filter((n) => n.nome !== padrao)]
      else escolhidos = [...lista.filter((n) => n.nome === 'edge'), ...lista.filter((n) => n.nome !== 'edge')]
    }
    for (const n of escolhidos) {
      const caminho = os === 'linux' ? achar(n.caminho) : existe(n.caminho) ? n.caminho : null
      if (caminho && solto(caminho, [`--app=${ok}`, '--window-size=1280,840'])) return true
    }
    return abrirUrl(ok)
  }

  return { abrirUrl, abrirPasta, revelar, lixeira, escolherPasta, abrirJanela }
}
