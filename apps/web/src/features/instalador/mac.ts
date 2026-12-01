// Mac script (bash): Homebrew, prerequisites, each item in a step, summary at the end and log.
import type { Item } from '@/lib/catalogo'
import { ascii } from '@/lib/formato'
import { comoUsar, ehManual, marketplace, mensagem, nomesArquivos, preRequisitos, shq, torch, type ContextoScript } from './comum'

const PRE_MAC: Record<string, string> = {
  git: 'git --version >/dev/null 2>&1 || brew install git',
  uv: 'tem uv || brew install uv',
  node: 'tem node || brew install node',
  ffmpeg: 'tem ffmpeg || brew install ffmpeg',
  espeak: 'tem espeak-ng || brew install espeak-ng',
  docker: 'tem docker || brew install --cask docker-desktop || brew install --cask docker',
  claude: 'tem claude || curl -fsSL https://claude.ai/install.sh | bash',
}

export function linhasMac(m: Item, c: ContextoScript, vistos = new Set<string>()): string[] {
  const L: string[] = []
  const i = m.i
  const n = shq(c.T.nome(m))
  const f = ' || ERRO=1'
  L.push(`passo "${n}"`)
  if (!m.os.mac) {
    L.push(`echo "${shq(c.T.t('sw.noOs', { x: n, os: 'Mac' }))}"`, `PULADOS="$PULADOS ${n};"`)
    return L
  }
  if (i.t === 'cmd') {
    for (const cmd of i.c || []) {
      const k = marketplace(cmd, vistos)
      if (k !== 2) L.push(cmd + (k ? '' : f))
    }
  } else if (i.t === 'one') L.push((i.mac || '') + f)
  else if (i.t === 'open') {
    const msg = mensagem(m, '', c.T)
    L.push(`echo "${shq(c.T.t('sw.getLink', { x: n }) + (msg ? ' ' + msg : ''))}"`, `LINKS+=("${n}: ${shq(i.mac || '')}")`)
  } else if (i.t === 'info') L.push(`echo "${shq(mensagem(m, '', c.T))}"`)
  else if (i.t === 'pip') L.push(`mkdir -p "${i.dir}" && cd "${i.dir}"${f}`, `uv venv --python 3.11 --allow-existing${f}`, `uv pip install --upgrade --torch-backend=auto ${i.pkgs}${f}`)
  else if (i.t === 'skilldir') L.push(`if [ -d "$HOME/.claude/skills/${i.dir}" ]; then git -C "$HOME/.claude/skills/${i.dir}" pull --ff-only --quiet; else git clone --depth 1 ${i.url} "$HOME/.claude/skills/${i.dir}"${f}; fi`)
  else if (i.t === 'repo') {
    L.push(`if [ -d "${i.dir}" ]; then git -C "${i.dir}" pull --ff-only --quiet; else git clone --depth 1 ${i.url} "${i.dir}"${f}; fi`, `cd "${i.dir}"${f}`)
    if (i.venv) L.push(`uv venv --python 3.11 --allow-existing${f}`)
    if (i.pipLocal) L.push(`uv pip install --upgrade --torch-backend=auto .${f}`)
    for (const cmd of i.all || []) {
      const k = marketplace(cmd, vistos)
      if (k !== 2) L.push(cmd.replace(/\{TORCH\}/g, torch('mac', c.marca)) + (k ? '' : f))
    }
    const msg = mensagem(m, 'mac', c.T)
    if (msg) L.push(`echo "${shq(msg)}"`)
  }
  L.push(ehManual(i) ? `MANUAIS="$MANUAIS ${n};"` : `fim "${n}"`)
  if (m.run && !ehManual(i)) L.push(`echo "${shq(c.T.t('sw.use', { x: comoUsar(m, 'mac', c) }))}"`)
  return L
}

function cabecalho(lista: readonly Item[], c: ContextoScript): string[] {
  const t = c.T.t
  const fn = nomesArquivos(c.T)
  return [
    '#!/bin/bash',
    '# ' + t('sw.titleMac'),
    '# ' + t('sw.made', { d: c.data, x: lista.map((m) => c.T.nome(m)).join(', ') }),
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
    `fim(){ if [ "$ERRO" = 1 ]; then FALHAS="$FALHAS $1;"; echo "${t('sw.failX', { x: '$1' })}"; else OK="$OK $1;"; echo "${t('sw.doneX', { x: '$1' })}"; fi; }`,
    'OK=""; FALHAS=""; MANUAIS=""; PULADOS=""; ERRO=0',
    `echo "${shq(t('sw.prepMac'))}"`,
    'if ! tem brew; then',
    `  echo "${shq(t('sw.brew'))}"`,
    '  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"',
    'fi',
    'if [ -x /opt/homebrew/bin/brew ]; then eval "$(/opt/homebrew/bin/brew shellenv)"; elif [ -x /usr/local/bin/brew ]; then eval "$(/usr/local/bin/brew shellenv)"; fi',
  ]
}

export function genMac(lista: readonly Item[], c: ContextoScript): string {
  const t = c.T.t
  const fn = nomesArquivos(c.T)
  const pre = preRequisitos(lista, 'mac')
  const L = [...cabecalho(lista, c), ...pre.map((n) => PRE_MAC[n])]
  const vistos = new Set<string>()
  for (const m of lista) L.push('', ...linhasMac(m, c, vistos))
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
