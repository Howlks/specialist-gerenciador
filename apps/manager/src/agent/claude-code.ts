// The Claude Code the agent runs: its version, the "Atualizar o Claude" job and the reasons it may not finish
// (claude-code-version.md). Nothing here runs on its own: the window asks, after the user confirms.
import { statSync } from 'node:fs'
import { CLAUDE_ACCEPT_MIN, CLAUDE_CODE_MIN, type ClaudeCodeState, type ClaudeUpdateResult, type Lang } from '../shared/types.ts'
import type { Env } from './env.ts'
import type { ExecLike } from './exec.ts'
import type { RunStep } from './jobs.ts'
import { cmpVersion } from './status.ts'

/** "2.1.29 (Claude Code)" → "2.1.29": the first x.y.z of the output, with its suffix. Anything else → null. */
export function parseClaudeVersion(text: string | null | undefined): string | null {
  const m = /(?:^|[^\d.])(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]*[0-9A-Za-z])?)/.exec(String(text || ''))
  return m ? m[1]! : null
}

/** Installed and below the minimum the manager needs. */
export const isOutdated = (version: string | null | undefined) => !!version && cmpVersion(version, CLAUDE_CODE_MIN) < 0

/** The folder of a path, on any system. */
export const folderOf = (path: string) => path.replace(/[\\/][^\\/]*$/, '') || path

const CLAUDE_NAMES = ['claude', 'claude.cmd', 'claude.exe', 'claude.ps1']

/** The path the elevated window runs: an existing file named claude, claude.cmd, claude.exe or claude.ps1. */
export function claudePathOk(path: string | null | undefined): path is string {
  if (!path) return false
  const name = path.split(/[\\/]/).pop()!.toLowerCase()
  if (!CLAUDE_NAMES.includes(name)) return false
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/** A PowerShell single-quoted string: only the single quote needs escaping, by doubling it. */
export const psQuote = (s: string) => "'" + s.replace(/'/g, "''") + "'"

/** Win32 ERROR_CANCELLED: the user said no to the Windows administrator prompt. */
export const UAC_REFUSED = 1223

/**
 * A script that starts `file` with `args` through the Windows shell, with `verb`, and waits for it to close. It uses
 * `Process.Start`, not `Start-Process`: Windows PowerShell 5.1's `Start-Process` turns the Win32 error into an
 * `InvalidOperationException` without an inner exception, so the error code would be lost. A failed start is told by
 * the Win32 error code, never by the localized message: 1223 exits with 1223; any other code is written to stderr as
 * `Win32 error <code>` and exits with 1.
 */
export function shellStartScript(file: string, args: string, verb: string): string {
  return [
    '$si = New-Object System.Diagnostics.ProcessStartInfo;',
    `$si.FileName = ${psQuote(file)};`,
    `$si.Arguments = ${psQuote(args)};`,
    '$si.UseShellExecute = $true;',
    `$si.Verb = ${psQuote(verb)};`,
    'try { $p = [System.Diagnostics.Process]::Start($si) } catch {',
    '$e = $_.Exception;',
    'while ($e -and -not ($e -is [System.ComponentModel.Win32Exception])) { $e = $e.InnerException };',
    `if ($e -and $e.NativeErrorCode -eq ${UAC_REFUSED}) { exit ${UAC_REFUSED} };`,
    "if ($e) { [Console]::Error.WriteLine('Win32 error ' + $e.NativeErrorCode + ': ' + $e.Message) } else { [Console]::Error.WriteLine($_.Exception.Message) };",
    'exit 1',
    '};',
    'if ($p) { $p.WaitForExit() };',
    'exit 0',
  ].join(' ')
}

/**
 * The script that opens a PowerShell window with administrator rights running `claude update`, with the absolute path
 * of the claude the agent runs. It waits for that window to close. A refused prompt exits with 1223.
 */
export function elevatedUpdateScript(claudePath: string): string {
  const inner = `& ${psQuote(claudePath)} update`
  return shellStartScript('powershell.exe', `-NoProfile -NoExit -Command "${inner}"`, 'runas')
}

/** The last lines of an output, without blanks (what the window shows for an unknown failure). */
export const tailOf = (text: string, n = 8) =>
  String(text || '')
    .split(/\r?\n|\r/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim())
    .slice(-n)

/** Why `claude update` left the version below the minimum (claude-code-version.md R11). */
export function classifyClaudeUpdate({ out, version, env }: { out: string; version: string | null; env: Env }): ClaudeUpdateResult['kind'] {
  if (version && !isOutdated(version)) return 'updated'
  if (env.DISABLE_UPDATES === '1' || /DISABLE_UPDATES/.test(out)) return 'blocked'
  if (/Claude is up to date!/.test(out)) return 'package-manager'
  if (/\bEPERM\b|\bEACCES\b|permission/i.test(out)) return 'permission'
  if (/\bEBUSY\b|resource busy or locked/i.test(out)) return 'busy'
  return 'other'
}

/** After these, the Windows administrator button shows (claude-code-version.md R12). */
const ADMIN_AFTER: ClaudeUpdateResult['kind'][] = ['permission', 'admin-refused', 'admin-still-old']

// Log lines: one line, in Portuguese and in English, like the queue's own lines.
export const LINES = {
  retryNoJson: 'O Claude Code não aceitou --json: rodando de novo sem ele. / Claude Code did not accept --json: running again without it.',
  oldClaude: (v: string) =>
    `! O Claude Code instalado (${v}) é mais antigo que a versão ${CLAUDE_CODE_MIN} de que o Specialist Agent precisa, e isso pode ter causado o erro. Use o botão "Atualizar o Claude" no topo da janela. / The installed Claude Code (${v}) is older than version ${CLAUDE_CODE_MIN}, which Specialist Agent needs, and that may have caused the error. Use the "Update Claude" button at the top of the window.`,
  approvalTooOld: (v: string | null) =>
    `! O marketplace pediu para rodar um comando, e aprovar esse comando pede o Claude Code ${CLAUDE_ACCEPT_MIN} ou mais novo; ${v ? `o instalado é o ${v}` : 'não consegui ler a versão instalada'}. Atualize pelo botão "Atualizar o Claude" e tente de novo. / The marketplace asked to run a command, and approving it needs Claude Code ${CLAUDE_ACCEPT_MIN} or newer; ${v ? `the installed one is ${v}` : 'the installed version could not be read'}. Update with the "Update Claude" button and try again.`,
  marketplaceGone: (mkt: string) =>
    `! O marketplace ${mkt} não tem mais o arquivo marketplace.json no repositório dele. O problema é do lado do marketplace, não do seu computador: tente de novo mais tarde ou veja o repositório do marketplace. / The ${mkt} marketplace no longer has its marketplace.json file in its repository. The problem is on the marketplace's side, not on your computer: try again later or check the marketplace's repository.`,
  pluginChanged: (shown: string, now: string | null) => {
    if (!now) return '! Não atualizei: o marketplace não oferece mais este plugin. / Not updated: the marketplace no longer offers this plugin.'
    const [pt, en] = now === shown ? [`mudou o conteúdo da ${now} sem mudar a versão`, `changed the content of ${now} without changing the version`] : [`agora oferece a ${now}`, `now offers ${now}`]
    return `! Não atualizei: a janela mostrou a versão ${shown}, e o marketplace ${pt}. Veja a novidade na lista e confirme de novo. / Not updated: the window showed version ${shown}, and the marketplace ${en}. See the new one in the list and confirm again.`
  },
  pluginCame: (v: string) => `Versão instalada: ${v}. / Installed version: ${v}.`,
  pluginCameUnknown: '! O Claude Code não disse qual versão do plugin ficou instalada. / Claude Code did not say which version of the plugin is installed.',
  pluginOther: (expected: string) => `! O marketplace mudou durante a atualização: a versão conferida era ${expected}. Veja o que chegou antes de usar o plugin. / The marketplace changed during the update: the version checked was ${expected}. Look at what came in before using the plugin.`,
  pluginOff: '! Desliguei o plugin: o que chegou não é permitido. / The plugin is now off: what came in is not allowed.',
  pluginStaysOn: '! O que chegou não é permitido, e não consegui desligar o plugin: desligue pela lista. / What came in is not allowed, and the plugin could not be turned off: turn it off in the list.',
  updated: (v: string) => `O Claude Code foi atualizado para a versão ${v}. / Claude Code was updated to version ${v}.`,
  stillOld: (v: string | null) =>
    `! O Claude Code continua ${v ? `na versão ${v}` : 'sem versão legível'}, abaixo da ${CLAUDE_CODE_MIN}. O motivo e o próximo passo estão no aviso do topo da janela. / Claude Code is still ${v ? `at version ${v}` : 'without a readable version'}, below ${CLAUDE_CODE_MIN}. The reason and the next step are in the notice at the top of the window.`,
  badPath: (p: string | null) =>
    `! Não achei um arquivo claude válido para rodar como administrador${p ? ` (${p})` : ''}. Nada foi aberto. / Could not find a valid claude file to run as administrator${p ? ` (${p})` : ''}. Nothing was opened.`,
  opening: 'O Windows vai pedir permissão de administrador; depois, uma janela do PowerShell roda claude update. Feche essa janela quando terminar. / Windows will ask for administrator permission; then a PowerShell window runs claude update. Close that window when it finishes.',
  refused: '! O pedido de administrador foi recusado. / The administrator request was refused.',
  noPowershell: '! O PowerShell não foi encontrado ou não abriu, e nenhuma janela de administrador foi aberta. / PowerShell was not found or did not start, and no administrator window was opened.',
}

const LABELS: Record<Lang, { update: string; admin: string }> = {
  pt: { update: 'Rodando claude update', admin: 'Rodando claude update como administrador' },
  en: { update: 'Running claude update', admin: 'Running claude update as administrator' },
}

/** The minutes of each wait (claude-code-version.md R10, R12). */
export const UPDATE_MS = 5 * 60e3
export const ADMIN_MS = 15 * 60e3

interface Deps {
  os: string
  env: Env
  exec: Pick<ExecLike, 'tool' | 'which'>
  /** Reads `claude --version` (again, with refresh) and what was read last. */
  claude: { version(refresh?: boolean): Promise<string | null>; knownVersion(): { version: string | null; where: string | null } }
  now?: () => Date
}

export type ClaudeCode = ReturnType<typeof createClaudeCode>

export function createClaudeCode({ os, env, exec, claude, now = () => new Date() }: Deps) {
  let result: ClaudeUpdateResult | null = null
  const at = () => now().toISOString()

  function state(): ClaudeCodeState {
    const { version, where } = claude.knownVersion()
    return { version, outdated: isOutdated(version), dir: where ? folderOf(where) : null, result }
  }

  /** Reads the version again ("Verificar de novo", "Detectar de novo"). A failed update that is now at the minimum becomes `updated`. */
  async function recheck() {
    const v = await claude.version(true)
    if (result && result.kind !== 'updated' && v && !isOutdated(v)) result = { kind: 'updated', version: v, at: at() }
    return state()
  }

  const installed = () => !!exec.which('claude')
  const canAdmin = () => os === 'win' && !!result && ADMIN_AFTER.includes(result.kind)

  /** One step: `claude update` (5 minutes, output in the log), then the version again and the reason. */
  function updateSteps(lang: Lang): RunStep[] {
    return [
      {
        k: 'fn',
        label: LABELS[lang].update,
        run: async (log) => {
          log('$ claude update')
          const r = await exec.tool('claude', ['update'], { timeout: UPDATE_MS, onData: log })
          if (r.missing) log('! claude: not found')
          const v = await claude.version(true)
          const out = `${r.out || ''}\n${r.err || ''}`
          const kind = classifyClaudeUpdate({ out, version: v, env })
          result = { kind, version: v, at: at(), ...(kind === 'other' ? { tail: tailOf(out) } : {}) }
          log(kind === 'updated' ? LINES.updated(v!) : LINES.stillOld(v))
          return { ok: kind === 'updated' }
        },
      },
    ]
  }

  /**
   * Windows, after a permission error: a PowerShell window with administrator rights runs `claude update` with the path
   * the agent resolves itself. Nothing from the window's call goes into the command. null: not offered here.
   */
  function adminSteps(lang: Lang): RunStep[] | null {
    if (!canAdmin()) return null
    return [
      {
        k: 'fn',
        label: LABELS[lang].admin,
        run: async (log) => {
          const path = exec.which('claude')
          if (!claudePathOk(path)) {
            log(LINES.badPath(path))
            return { ok: false }
          }
          log(LINES.opening)
          const r = await exec.tool('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', elevatedUpdateScript(path)], { timeout: ADMIN_MS, onData: log })
          // PowerShell missing or not started (no exit code and no signal): no window opened, so not "the window closed".
          const noStart = !!r.missing || (r.code === null && !r.signal)
          if (r.code === UAC_REFUSED) log(LINES.refused)
          if (noStart) log(LINES.noPowershell)
          const v = await claude.version(true)
          const kind: ClaudeUpdateResult['kind'] =
            v && !isOutdated(v) ? 'updated' : r.code === UAC_REFUSED ? 'admin-refused' : noStart ? 'other' : 'admin-still-old'
          result = { kind, version: v, at: at(), ...(kind === 'other' ? { tail: tailOf(`${LINES.noPowershell}\n${r.error || ''}\n${r.err || ''}`) } : {}) }
          log(kind === 'updated' ? LINES.updated(v!) : LINES.stillOld(v))
          return { ok: kind === 'updated' }
        },
      },
    ]
  }

  return { state, recheck, installed, canAdmin, updateSteps, adminSteps }
}
