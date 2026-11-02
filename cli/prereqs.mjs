// O que precisa estar no computador antes (Git, uv, Node.js...): checar e instalar.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export const PRE_ORDER = ['git', 'uv', 'node', 'ffmpeg', 'espeak', 'docker', 'claude']
export const PRE_LABELS = { git: 'Git', uv: 'uv (Python)', node: 'Node.js', ffmpeg: 'FFmpeg', espeak: 'eSpeak NG', docker: 'Docker Desktop', claude: 'Claude Code' }
const BIN = { git: 'git', uv: 'uv', node: 'node', ffmpeg: 'ffmpeg', espeak: 'espeak-ng', docker: 'docker', claude: 'claude' }

// Mesma regra do site: só conta o que é preciso para os itens que têm versão para este sistema.
export function neededPrereqs(list, os) {
  const n = new Set()
  for (const m of list) {
    if (!m.os[os]) continue
    m.need.forEach((x) => n.add(x))
  }
  return [...PRE_ORDER.filter((x) => n.has(x)), ...[...n].filter((x) => !PRE_ORDER.includes(x))]
}

export function commandExists(cmd, os) {
  try {
    const r = os === 'win'
      ? spawnSync('where', [cmd], { stdio: 'ignore', windowsHide: true })
      : spawnSync('sh', ['-c', 'command -v "$1" >/dev/null 2>&1', 'sh', cmd], { stdio: 'ignore' })
    return r.status === 0
  } catch {
    return false
  }
}

// true = tem, false = falta, null = não sei checar.
export function hasPrereq(id, os) {
  if (id === 'espeak' && os === 'win') return existsSync(join(process.env.ProgramFiles || 'C:\\Program Files', 'eSpeak NG'))
  if (id === 'git' && os === 'mac') {
    // No Mac, /usr/bin/git existe mesmo sem as ferramentas instaladas.
    try {
      return spawnSync('git', ['--version'], { stdio: 'ignore' }).status === 0
    } catch {
      return false
    }
  }
  if (!BIN[id]) return null
  return commandExists(BIN[id], os)
}

const WINGET = { git: 'Git.Git', node: 'OpenJS.NodeJS.LTS', ffmpeg: 'Gyan.FFmpeg', docker: 'Docker.DockerDesktop' }
const BREW = { git: 'git', uv: 'uv', node: 'node', ffmpeg: 'ffmpeg', espeak: 'espeak-ng' }
const LINUX_PKG = { git: 'git', node: 'nodejs npm', ffmpeg: 'ffmpeg', espeak: 'espeak-ng' }
// Textos dos passos. O app desktop troca por outro idioma (env.tx).
export const PRE_TXT = {
  noWinget: (label) => `Falta o ${label} e não achei o winget. Instale o "Instalador de Aplicativo" pela Microsoft Store e rode de novo.`,
  docker: 'Abra o Docker Desktop uma vez antes de usar. Ele pode pedir para reiniciar o computador.',
  espeak: 'Falta o eSpeak NG, usado nas vozes em português. Abri a página: baixe e instale o arquivo .msi.',
  before: (label) => `Instale o ${label} antes de usar.`,
  distro: (names) => `Instale ${names} pelo gerenciador de pacotes da sua distribuição.`,
  dockerLinux: 'Instale o Docker seguindo o guia da página que abri.',
}
const ps = (script) => ({ type: 'exec', file: 'powershell', args: ['-NoProfile', '-ExecutionPolicy', 'ByPass', '-Command', script] })

// Passos para instalar o que falta. env.has(cmd) diz se um programa existe; env.isRoot evita o sudo.
export function prereqSteps(missing, os, env, labels = PRE_LABELS) {
  const steps = []
  const T = { ...PRE_TXT, ...(env.tx || {}) }
  const DOCKER_NOTE = T.docker
  const label = (id) => labels[id] || PRE_LABELS[id] || id
  const manual = (id, text) => steps.push({ type: 'msg', text, label: label(id), manual: true })
  if (os === 'win') {
    const hasWinget = env.has('winget')
    for (const id of missing) {
      if (WINGET[id]) {
        if (!hasWinget) manual(id, T.noWinget(label(id)))
        else steps.push({ type: 'exec', file: 'winget', args: ['install', '-e', '--id', WINGET[id], '--accept-source-agreements', '--accept-package-agreements'], label: label(id) })
        if (id === 'docker' && hasWinget) steps.push({ type: 'msg', text: DOCKER_NOTE, label: label(id) })
      } else if (id === 'uv') steps.push({ ...ps('irm https://astral.sh/uv/install.ps1 | iex'), label: label(id) })
      else if (id === 'claude') steps.push({ ...ps('irm https://claude.ai/install.ps1 | iex'), label: label(id) })
      else if (id === 'espeak') {
        steps.push({ type: 'open', url: 'https://github.com/espeak-ng/espeak-ng/releases/latest', label: label(id) })
        manual(id, T.espeak)
      } else manual(id, T.before(label(id)))
    }
    return steps
  }
  if (os === 'mac') {
    const brewIds = missing.filter((id) => BREW[id] || id === 'docker')
    if ((brewIds.length || env.wantBrew) && !env.has('brew')) {
      steps.push({ type: 'shell', cmd: '/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"', label: 'Homebrew' })
    }
    for (const id of missing) {
      if (BREW[id]) steps.push({ type: 'shell', cmd: `brew install ${BREW[id]}`, label: label(id) })
      else if (id === 'docker') {
        steps.push({ type: 'shell', cmd: 'brew install --cask docker-desktop || brew install --cask docker', label: label(id) })
        steps.push({ type: 'msg', text: DOCKER_NOTE, label: label(id) })
      } else if (id === 'claude') steps.push({ type: 'shell', cmd: 'curl -fsSL https://claude.ai/install.sh | bash', label: label(id) })
      else manual(id, T.before(label(id)))
    }
    return steps
  }
  // Linux: instaladores oficiais para uv e Claude Code; o resto pelo gerenciador de pacotes.
  const system = missing.filter((id) => LINUX_PKG[id])
  if (system.length) {
    const names = system.map((id) => label(id)).join(', ')
    const sudo = env.isRoot ? '' : 'sudo '
    const pkgs = env.has('brew') ? system.map((id) => BREW[id]).join(' ') : system.map((id) => LINUX_PKG[id]).join(' ')
    if (env.has('brew')) steps.push({ type: 'shell', cmd: `brew install ${pkgs}`, label: names })
    else if (!env.isRoot && !env.has('sudo')) manual(system[0], T.distro(names))
    else if (env.has('apt-get')) steps.push({ type: 'shell', cmd: `${sudo}apt-get update && ${sudo}apt-get install -y ${pkgs}`, label: names })
    else if (env.has('dnf')) steps.push({ type: 'shell', cmd: `${sudo}dnf install -y ${pkgs}`, label: names })
    else if (env.has('pacman')) steps.push({ type: 'shell', cmd: `${sudo}pacman -S --needed --noconfirm ${pkgs}`, label: names })
    else if (env.has('zypper')) steps.push({ type: 'shell', cmd: `${sudo}zypper install -y ${pkgs}`, label: names })
    else manual(system[0], T.distro(names))
  }
  for (const id of missing) {
    if (LINUX_PKG[id]) continue
    if (id === 'uv') steps.push({ type: 'shell', cmd: 'curl -LsSf https://astral.sh/uv/install.sh | sh', label: label(id) })
    else if (id === 'claude') steps.push({ type: 'shell', cmd: 'curl -fsSL https://claude.ai/install.sh | bash', label: label(id) })
    else if (id === 'docker') {
      steps.push({ type: 'open', url: 'https://docs.docker.com/engine/install/', label: label(id) })
      manual(id, T.dockerLinux)
    } else manual(id, T.before(label(id)))
  }
  return steps
}
