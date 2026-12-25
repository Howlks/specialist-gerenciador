// PowerShell script for Windows: prerequisites with winget, each item in a step, summary at the end and log.
import type { Item } from '@/lib/catalog'
import { ascii } from '@/lib/format'
import { commitOf, isBlocked } from '../security/security'
import { winAgentCheck } from './agent-check'
import { howToUse, isManualInstall, marketplace, message, fileNames, prerequisites, psQuote, quoteWithVar, torch, winMcp, type ScriptContext } from './common'

function prerequisite(n: string, c: ScriptContext): string {
  const t = c.T.t
  const lines: Record<string, string> = {
    git: 'if (-not (Tem git)) { Instalar-Winget "Git.Git" "Git" }',
    // Same rule as the core plan: winget when there is one, otherwise uv's official installer.
    uv: `if (-not (Tem uv)) { Write-Host "${psQuote(t('sw.uv'))}" -ForegroundColor Yellow; if (Tem winget) { winget install -e --id astral-sh.uv --silent --disable-interactivity --accept-source-agreements --accept-package-agreements } else { powershell -NoProfile -ExecutionPolicy ByPass -Command "irm https://astral.sh/uv/install.ps1 | iex" }; Atualizar-Path }`,
    node: 'if (-not (Tem node)) { Instalar-Winget "OpenJS.NodeJS.LTS" "Node.js" }',
    ffmpeg: 'if (-not (Tem ffmpeg)) { Instalar-Winget "Gyan.FFmpeg" "FFmpeg" }',
    espeak: `if (-not (Test-Path (Join-Path $env:ProgramFiles "eSpeak NG"))) { Write-Host "${psQuote(t('sw.espeak'))}" -ForegroundColor Yellow; $links += "eSpeak NG: https://github.com/espeak-ng/espeak-ng/releases/latest" }`,
    docker: `if (-not (Tem docker)) { Instalar-Winget "Docker.DockerDesktop" "Docker Desktop"; Write-Host "${psQuote(t('sw.docker'))}" -ForegroundColor Yellow }`,
    claude: `if (-not (Tem claude)) { Write-Host "${psQuote(t('sw.claude'))}" -ForegroundColor Yellow; powershell -NoProfile -ExecutionPolicy ByPass -Command "irm https://claude.ai/install.ps1 | iex"; Atualizar-Path }`,
  }
  return lines[n] || ''
}

/**
 * Updates a folder that is already a clone, as the manager does (R21, `manager/install-update-toggle-remove.md` R6): on a
 * branch, pull the remote HEAD; on a detached HEAD (a folder the manager took to a released commit), fetch the remote HEAD,
 * with `--depth 1` only in a shallow clone, and check it out. `dir` comes already quoted (or is a variable). Inline, with no
 * function from the header, since the drawer shows an item's lines alone.
 */
export const winGitUpdate = (dir: string) =>
  `git -C ${dir} symbolic-ref -q HEAD | Out-Null; if ($LASTEXITCODE -eq 0) { git -C ${dir} pull --ff-only --quiet origin HEAD } ` +
  `elseif ((git -C ${dir} rev-parse --is-shallow-repository) -eq "true") { git -C ${dir} fetch --quiet --depth 1 origin HEAD; if ($LASTEXITCODE -eq 0) { git -C ${dir} checkout --quiet --detach FETCH_HEAD } } ` +
  `else { git -C ${dir} fetch --quiet origin HEAD; if ($LASTEXITCODE -eq 0) { git -C ${dir} checkout --quiet --detach FETCH_HEAD } }`

/**
 * Clones a `repo` or `skilldir` item at the analyzed commit (security-phase-2 R18, `site/scripts-and-zip.md` R27): a fresh
 * clone downloads that commit and checks it out, detached; a folder that already exists is left as it is, so the script never
 * takes it to an unanalyzed HEAD. `dir` comes already quoted (or is a variable); `commit` is 40 hex (`COMMIT_RE`).
 */
export const winPinnedClone = (url: string, dir: string, commit: string) =>
  `if (-not (Test-Path ${dir})) { git clone --depth 1 ${url} ${dir}; if ($LASTEXITCODE -eq 0) { git -C ${dir} fetch --quiet --depth 1 origin ${commit} }; ` +
  `if ($LASTEXITCODE -eq 0) { git -C ${dir} checkout --quiet --detach ${commit} }; if ($LASTEXITCODE -ne 0) { $erro = $true } }`

/** Claude Code's folder, as the manager and the terminal find it: `$env:CLAUDE_CONFIG_DIR` when it is set, else `~/.claude`. */
export const WIN_CLAUDE_DIR = '$(if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME ".claude" })'

export function winLines(m: Item, c: ScriptContext, seen = new Set<string>()): string[] {
  const L: string[] = []
  const i = m.i
  const n = psQuote(c.T.name(m))
  const chk = ' ; if ($LASTEXITCODE -ne 0) { $erro = $true }'
  L.push(`Passo "${n}"`)
  // Curation blocked it (security-phase-2 R13): skipped before any other check, as in the core plan.
  if (isBlocked(m)) {
    L.push(`Write-Host "${psQuote(c.T.t('sw.blocked', { x: n }))}" -ForegroundColor DarkYellow`, `$pulados += "${n}"`)
    return L
  }
  // No Windows version, or a one-line install with no Windows command: skipped, as in the core plan.
  if (!m.os.win || (i.t === 'one' && !i.win?.trim())) {
    L.push(`Write-Host "${psQuote(c.T.t('sw.noOs', { x: n, os: 'Windows' }))}" -ForegroundColor DarkYellow`, `$pulados += "${n}"`)
    return L
  }
  if (i.t === 'cmd') {
    for (const cmd of i.c || []) {
      const k = marketplace(cmd, seen)
      if (k === 2) continue
      const w = winMcp(cmd)
      L.push((w.includes(' -- ') ? `cmd /c "${w}"` : w) + (k ? '' : chk))
    }
  } else if (i.t === 'one') L.push(`powershell -NoProfile -ExecutionPolicy ByPass -Command "${i.win}"${chk}`)
  else if (i.t === 'open') {
    const msg = message(m, '', c.T)
    L.push(`Write-Host "${psQuote(c.T.t('sw.getLink', { x: n }) + (msg ? ' ' + msg : ''))}" -ForegroundColor Yellow`, `$links += "${n}: ${psQuote(i.win || '')}"`)
  } else if (i.t === 'info' || i.t === 'rulefile') L.push(`Write-Host "${psQuote(message(m, '', c.T))}" -ForegroundColor Yellow`)
  else if (i.t === 'pip') L.push(`New-Item -ItemType Directory -Force -Path "${i.dir}" | Out-Null`, `Set-Location "${i.dir}"`, `uv venv --python 3.11 --allow-existing${chk}`, `uv pip install --upgrade --torch-backend=auto ${i.pkgs}${chk}`)
  else if (i.t === 'skilldir') {
    const commit = commitOf(m)
    L.push(`$destino = Join-Path ${WIN_CLAUDE_DIR} "skills\\${i.dir}"`, commit ? winPinnedClone(i.url ?? '', '$destino', commit) : `if (-not (Test-Path $destino)) { git clone --depth 1 ${i.url} $destino${chk} } else { ${winGitUpdate('$destino')} }`)
  } else if (i.t === 'agentfile') {
    const commit = commitOf(m)
    const dir = `"${i.dir}"`
    L.push(commit ? winPinnedClone(i.url ?? '', dir, commit) : `if (-not (Test-Path ${dir})) { git clone --depth 1 ${i.url} ${dir}${chk} } else { ${winGitUpdate(dir)} }`, `New-Item -ItemType Directory -Force -Path (Join-Path ${WIN_CLAUDE_DIR} "agents") | Out-Null`)
    // An agent that asks for something else is not copied, and one of the same name with another text is left alone (core/agents-in-catalog.md R2, R3, R10).
    for (const a of i.agents ?? []) {
      const name = a.file.split('/').pop()
      const from = `"${i.dir}/${a.file}"`
      L.push(
        `$destino = Join-Path ${WIN_CLAUDE_DIR} "agents\\${name}"`,
        `if (-not (Test-Path ${from})) { $erro = $true } elseif (-not (${winAgentCheck(from, a)})) { Write-Host "${psQuote(c.T.t('sw.agentUnchecked', { x: a.name, id: m.id }))}" -ForegroundColor Yellow; $erro = $true } elseif ((Test-Path $destino) -and ((Get-FileHash ${from}).Hash -ne (Get-FileHash $destino).Hash)) { Write-Host "${psQuote(c.T.t('sw.agentKept', { x: name ?? '' }))}" -ForegroundColor Yellow; $erro = $true } else { Copy-Item ${from} $destino }`,
      )
    }
  } else if (i.t === 'repo') {
    const commit = commitOf(m)
    L.push(commit ? winPinnedClone(i.url ?? '', `"${i.dir}"`, commit) : `if (-not (Test-Path "${i.dir}")) { git clone --depth 1 ${i.url} "${i.dir}"${chk} } else { ${winGitUpdate(`"${i.dir}"`)} }`, `Set-Location "${i.dir}"`)
    if (i.venv) L.push(`uv venv --python 3.11 --allow-existing${chk}`)
    if (i.pipLocal) L.push(`uv pip install --upgrade --torch-backend=auto .${chk}`)
    for (const cmd of i.all || []) {
      const k = marketplace(cmd, seen)
      if (k === 2) continue
      L.push(winMcp(cmd).replace(/\{TORCH\}/g, torch('win', c.brand)) + (k ? '' : chk))
    }
    const msg = message(m, 'win', c.T)
    if (msg) L.push(`Write-Host "${psQuote(msg)}" -ForegroundColor Yellow`)
  }
  L.push(isManualInstall(i) ? `$manuais += "${n}"` : `Fim "${n}"`)
  if (m.run && !isManualInstall(i)) L.push(`Write-Host "${psQuote(c.T.t('sw.use', { x: howToUse(m, 'win', c) }))}"`)
  return L
}

function header(list: readonly Item[], c: ScriptContext): string[] {
  const t = c.T.t
  const fn = fileNames(c.T)
  return [
    '# ' + t('sw.titleWin'),
    '# ' + t('sw.made', { d: c.date, x: list.map((m) => c.T.name(m)).join(', ') }),
    '# ' + t('sw.from', { r: fn.readme }),
    '',
    '$ErrorActionPreference = "Continue"',
    '# ' + t('sw.quiet'),
    '$env:BROWSER = "none"; $env:NO_UPDATE_NOTIFIER = "1"; $env:npm_config_update_notifier = "false"; $env:npm_config_prefer_online = "true"; $env:PIP_DISABLE_PIP_VERSION_CHECK = "1"',
    '$base = Join-Path $HOME "SpecialistAgent"',
    'New-Item -ItemType Directory -Force -Path $base | Out-Null',
    `try { Start-Transcript -Path (Join-Path $base "${fn.log}") -Append | Out-Null } catch {}`,
    'function Atualizar-Path { $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";" + (Join-Path $HOME ".local\\bin") }',
    'function Tem($c) { [bool](Get-Command $c -ErrorAction SilentlyContinue) }',
    'function Instalar-Winget($id, $nome) {',
    `  if (-not (Tem winget)) { Write-Host "${psQuote(t('sw.noWinget'))}" -ForegroundColor Red; return }`,
    `  Write-Host "${quoteWithVar(psQuote, (x) => t('sw.installingX', { x }), '$nome')}" -ForegroundColor Yellow`,
    '  winget install -e --id $id --silent --disable-interactivity --accept-source-agreements --accept-package-agreements',
    '  Atualizar-Path',
    '}',
    'function Passo($nome) { Write-Host ""; Write-Host "=== $nome ===" -ForegroundColor Cyan; Set-Location $base; $script:erro = $false }',
    `function Fim($nome) { if ($script:erro) { $script:falhas += $nome; Write-Host "${quoteWithVar(psQuote, (x) => t('sw.failX', { x }), '$nome')}" -ForegroundColor Red } else { $script:ok += $nome; Write-Host "${quoteWithVar(psQuote, (x) => t('sw.doneX', { x }), '$nome')}" -ForegroundColor Green } }`,
    '$ok = @(); $falhas = @(); $manuais = @(); $pulados = @(); $links = @(); $erro = $false',
    'Atualizar-Path',
    `Write-Host "${psQuote(t('sw.prepPC'))}" -ForegroundColor Cyan`,
  ]
}

function summary(c: ScriptContext, hasClaude: boolean): string[] {
  const t = c.T.t
  const fn = fileNames(c.T)
  const L = [
    '', 'Set-Location $base', 'Write-Host ""', `Write-Host "${psQuote(t('sw.sum'))}" -ForegroundColor Cyan`,
    `if ($ok.Count -gt 0) { Write-Host ("${psQuote(t('sw.ready'))} " + ($ok -join ", ")) -ForegroundColor Green }`,
    `if ($manuais.Count -gt 0) { Write-Host ("${psQuote(t('sw.manual'))} " + ($manuais -join ", ")) -ForegroundColor Yellow }`,
    `if ($links.Count -gt 0) { Write-Host "${psQuote(t('sw.links'))}" -ForegroundColor Yellow; $links | ForEach-Object { Write-Host "  $_" } }`,
    `if ($pulados.Count -gt 0) { Write-Host ("${psQuote(t('sw.skipped', { os: 'Windows' }))} " + ($pulados -join ", ")) -ForegroundColor DarkYellow }`,
    `if ($falhas.Count -gt 0) { Write-Host ("${psQuote(t('sw.problems'))} " + ($falhas -join ", ") + ". ${psQuote(t('sw.logAt'))} " + (Join-Path $base "${fn.log}")) -ForegroundColor Red }`,
    `Write-Host ("${psQuote(t('sw.folder'))} " + $base)`,
  ]
  if (hasClaude) L.push(`Write-Host "${psQuote(t('sw.firstClaude'))}"`)
  L.push('try { Stop-Transcript | Out-Null } catch {}')
  return L
}

export function genWin(list: readonly Item[], c: ScriptContext): string {
  const pre = prerequisites(list, 'win')
  const L = [...header(list, c), ...pre.map((n) => prerequisite(n, c))]
  const seen = new Set<string>()
  for (const m of list) L.push('', ...winLines(m, c, seen))
  L.push(...summary(c, pre.includes('claude')))
  return ascii(L.join('\n'))
}
