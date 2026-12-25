// Mac script (bash): Homebrew, prerequisites, each item in a step, summary at the end and log.
import type { Item } from '@/lib/catalog'
import { ascii } from '@/lib/format'
import { commitOf, isBlocked } from '../security/security'
import { macAgentCheck } from './agent-check'
import { howToUse, isManualInstall, marketplace, message, fileNames, prerequisites, quoteWithVar, shq, torch, type ScriptContext } from './common'

const PRE_MAC: Record<string, string> = {
  git: 'git --version >/dev/null 2>&1 || brew install git',
  uv: 'tem uv || brew install uv',
  node: 'tem node || brew install node',
  ffmpeg: 'tem ffmpeg || brew install ffmpeg',
  espeak: 'tem espeak-ng || brew install espeak-ng',
  docker: 'tem docker || brew install --cask docker-desktop || brew install --cask docker',
  claude: 'tem claude || curl -fsSL https://claude.ai/install.sh | bash',
}

/**
 * Updates a folder that is already a clone, as the manager does (R21, `manager/install-update-toggle-remove.md` R6): on a
 * branch, pull the remote HEAD; on a detached HEAD (a folder the manager took to a released commit), fetch the remote HEAD,
 * with `--depth 1` only in a shallow clone, and check it out. `dir` comes already quoted. Inline, with no function from the
 * header, since the drawer shows an item's lines alone.
 */
export const macGitUpdate = (dir: string) =>
  `if git -C ${dir} symbolic-ref -q HEAD >/dev/null; then git -C ${dir} pull --ff-only --quiet origin HEAD; ` +
  `elif [ "$(git -C ${dir} rev-parse --is-shallow-repository)" = true ]; then git -C ${dir} fetch --quiet --depth 1 origin HEAD && git -C ${dir} checkout --quiet --detach FETCH_HEAD; ` +
  `else git -C ${dir} fetch --quiet origin HEAD && git -C ${dir} checkout --quiet --detach FETCH_HEAD; fi`

/**
 * Clones a `repo` or `skilldir` item at the analyzed commit (security-phase-2 R18, `site/scripts-and-zip.md` R27): a fresh
 * clone downloads that commit and checks it out, detached; a folder that already exists is left as it is, so the script never
 * takes it to an unanalyzed HEAD. `dir` comes already quoted; `commit` is 40 hex (`COMMIT_RE`).
 */
export const macPinnedClone = (url: string, dir: string, commit: string) =>
  `if [ ! -d ${dir} ]; then { git clone --depth 1 ${url} ${dir} && git -C ${dir} fetch --quiet --depth 1 origin ${commit} && git -C ${dir} checkout --quiet --detach ${commit}; } || ERRO=1; fi`

/** Claude Code's folder, as the manager and the terminal find it: `$CLAUDE_CONFIG_DIR` when it is set, else `~/.claude`. Goes inside double quotes. */
export const MAC_CLAUDE_DIR = '${CLAUDE_CONFIG_DIR:-$HOME/.claude}'

export function macLines(m: Item, c: ScriptContext, seen = new Set<string>()): string[] {
  const L: string[] = []
  const i = m.i
  const n = shq(c.T.name(m))
  const f = ' || ERRO=1'
  L.push(`passo "${n}"`)
  // Curation blocked it (security-phase-2 R13): skipped before any other check, as in the core plan.
  if (isBlocked(m)) {
    L.push(`echo "${shq(c.T.t('sw.blocked', { x: n }))}"`, `PULADOS="$PULADOS ${n};"`)
    return L
  }
  // No Mac version, or a one-line install with no Mac command: skipped, as in the core plan.
  if (!m.os.mac || (i.t === 'one' && !i.mac?.trim())) {
    L.push(`echo "${shq(c.T.t('sw.noOs', { x: n, os: 'Mac' }))}"`, `PULADOS="$PULADOS ${n};"`)
    return L
  }
  if (i.t === 'cmd') {
    for (const cmd of i.c || []) {
      const k = marketplace(cmd, seen)
      if (k !== 2) L.push(cmd + (k ? '' : f))
    }
  } else if (i.t === 'one') L.push((i.mac || '') + f)
  else if (i.t === 'open') {
    const msg = message(m, '', c.T)
    L.push(`echo "${shq(c.T.t('sw.getLink', { x: n }) + (msg ? ' ' + msg : ''))}"`, `LINKS+=("${n}: ${shq(i.mac || '')}")`)
  } else if (i.t === 'info' || i.t === 'rulefile') L.push(`echo "${shq(message(m, '', c.T))}"`)
  else if (i.t === 'pip') L.push(`mkdir -p "${i.dir}" && cd "${i.dir}"${f}`, `uv venv --python 3.11 --allow-existing${f}`, `uv pip install --upgrade --torch-backend=auto ${i.pkgs}${f}`)
  else if (i.t === 'skilldir') {
    const commit = commitOf(m)
    const dir = `"${MAC_CLAUDE_DIR}/skills/${i.dir}"`
    L.push(commit ? macPinnedClone(i.url ?? '', dir, commit) : `if [ -d ${dir} ]; then ${macGitUpdate(dir)}; else git clone --depth 1 ${i.url} ${dir}${f}; fi`)
  } else if (i.t === 'agentfile') {
    const commit = commitOf(m)
    const dir = `"${i.dir}"`
    L.push(commit ? macPinnedClone(i.url ?? '', dir, commit) : `if [ -d ${dir} ]; then ${macGitUpdate(dir)}; else git clone --depth 1 ${i.url} ${dir}${f}; fi`, `mkdir -p "${MAC_CLAUDE_DIR}/agents"`)
    // An agent that asks for something else is not copied, and one of the same name with another text is left alone (core/agents-in-catalog.md R2, R3, R10).
    for (const a of i.agents ?? []) {
      const name = a.file.split('/').pop()
      const to = `"${MAC_CLAUDE_DIR}/agents/${name}"`
      L.push(`if ! { ${macAgentCheck(`"${i.dir}/${a.file}"`, a)}; }; then echo "${shq(c.T.t('sw.agentUnchecked', { x: a.name, id: m.id }))}"; ERRO=1; elif [ -e ${to} ] && ! cmp -s "${i.dir}/${a.file}" ${to}; then echo "${shq(c.T.t('sw.agentKept', { x: name ?? '' }))}"; ERRO=1; else cp "${i.dir}/${a.file}" ${to}${f}; fi`)
    }
  } else if (i.t === 'repo') {
    const commit = commitOf(m)
    L.push(commit ? macPinnedClone(i.url ?? '', `"${i.dir}"`, commit) : `if [ -d "${i.dir}" ]; then ${macGitUpdate(`"${i.dir}"`)}; else git clone --depth 1 ${i.url} "${i.dir}"${f}; fi`, `cd "${i.dir}"${f}`)
    if (i.venv) L.push(`uv venv --python 3.11 --allow-existing${f}`)
    if (i.pipLocal) L.push(`uv pip install --upgrade --torch-backend=auto .${f}`)
    for (const cmd of i.all || []) {
      const k = marketplace(cmd, seen)
      if (k !== 2) L.push(cmd.replace(/\{TORCH\}/g, torch('mac', c.brand)) + (k ? '' : f))
    }
    const msg = message(m, 'mac', c.T)
    if (msg) L.push(`echo "${shq(msg)}"`)
  }
  L.push(isManualInstall(i) ? `MANUAIS="$MANUAIS ${n};"` : `fim "${n}"`)
  if (m.run && !isManualInstall(i)) L.push(`echo "${shq(c.T.t('sw.use', { x: howToUse(m, 'mac', c) }))}"`)
  return L
}

function header(list: readonly Item[], c: ScriptContext): string[] {
  const t = c.T.t
  const fn = fileNames(c.T)
  return [
    '#!/bin/bash',
    '# ' + t('sw.titleMac'),
    '# ' + t('sw.made', { d: c.date, x: list.map((m) => c.T.name(m)).join(', ') }),
    '# ' + t('sw.from', { r: fn.readme }),
    '',
    'BASE="$HOME/SpecialistAgent"',
    'mkdir -p "$BASE"',
    `exec > >(tee -a "$BASE/${fn.log}") 2>&1`,
    'export PATH="$HOME/.local/bin:$PATH"',
    '# ' + t('sw.quiet'),
    'export BROWSER=none NO_UPDATE_NOTIFIER=1 npm_config_update_notifier=false npm_config_prefer_online=true PIP_DISABLE_PIP_VERSION_CHECK=1 HOMEBREW_NO_ENV_HINTS=1',
    'LINKS=()',
    'tem(){ command -v "$1" >/dev/null 2>&1; }',
    'passo(){ echo; echo "=== $1 ==="; cd "$BASE"; ERRO=0; }',
    `fim(){ if [ "$ERRO" = 1 ]; then FALHAS="$FALHAS $1;"; echo "${quoteWithVar(shq, (x) => t('sw.failX', { x }), '$1')}"; else OK="$OK $1;"; echo "${quoteWithVar(shq, (x) => t('sw.doneX', { x }), '$1')}"; fi; }`,
    'OK=""; FALHAS=""; MANUAIS=""; PULADOS=""; ERRO=0',
    `echo "${shq(t('sw.prepMac'))}"`,
    'if ! tem brew; then',
    `  echo "${shq(t('sw.brew'))}"`,
    '  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"',
    'fi',
    'if [ -x /opt/homebrew/bin/brew ]; then eval "$(/opt/homebrew/bin/brew shellenv)"; elif [ -x /usr/local/bin/brew ]; then eval "$(/usr/local/bin/brew shellenv)"; fi',
  ]
}

export function genMac(list: readonly Item[], c: ScriptContext): string {
  const t = c.T.t
  const fn = fileNames(c.T)
  const pre = prerequisites(list, 'mac')
  const L = [...header(list, c), ...pre.map((n) => PRE_MAC[n])]
  const seen = new Set<string>()
  for (const m of list) L.push('', ...macLines(m, c, seen))
  L.push(
    '', 'cd "$BASE"', `echo; echo "${shq(t('sw.sum'))}"`,
    `[ -n "$OK" ] && echo "${shq(t('sw.ready'))}$OK"`,
    `[ -n "$MANUAIS" ] && echo "${shq(t('sw.manual'))}$MANUAIS"`,
    `if [ \${#LINKS[@]} -gt 0 ]; then echo "${shq(t('sw.links'))}"; for l in "\${LINKS[@]}"; do echo "  $l"; done; fi`,
    `[ -n "$PULADOS" ] && echo "${shq(t('sw.skipped', { os: 'Mac' }))}$PULADOS"`,
    `[ -n "$FALHAS" ] && echo "${shq(t('sw.problems'))}$FALHAS ${shq(t('sw.logAt'))} $BASE/${fn.log}"`,
    `echo "${shq(t('sw.folder'))} $BASE"`,
  )
  if (pre.includes('claude')) L.push(`echo "${shq(t('sw.firstClaude'))}"`)
  L.push('exit 0')
  return ascii(L.join('\n'))
}
