// What needs to be on the computer beforehand (Git, uv, Node.js...): which ones are missing and how to install them.
import type { CatalogItem, OS, Step } from './types.ts'

export const PRE_ORDER = ['git', 'uv', 'node', 'ffmpeg', 'espeak', 'docker', 'claude'] as const
export const PRE_LABELS: Record<string, string> = { git: 'Git', uv: 'uv (Python)', node: 'Node.js', ffmpeg: 'FFmpeg', espeak: 'eSpeak NG', docker: 'Docker Desktop', claude: 'Claude Code' }
/** Program that shows whether the prerequisite is installed. */
export const PRE_BIN: Record<string, string> = { git: 'git', uv: 'uv', node: 'node', ffmpeg: 'ffmpeg', espeak: 'espeak-ng', docker: 'docker', claude: 'claude' }

const ORDER: readonly string[] = PRE_ORDER

/** Only counts what is needed for the items that have a version for this system. */
export function neededPrereqs(list: readonly Pick<CatalogItem, 'os' | 'need'>[], os: OS): string[] {
  const n = new Set<string>()
  for (const m of list) {
    if (!m.os[os]) continue
    m.need.forEach((x) => n.add(x))
  }
  return [...ORDER.filter((x) => n.has(x)), ...[...n].filter((x) => !ORDER.includes(x))]
}

const WINGET: Record<string, string> = { git: 'Git.Git', node: 'OpenJS.NodeJS.LTS', ffmpeg: 'Gyan.FFmpeg', docker: 'Docker.DockerDesktop' }
const BREW: Record<string, string> = { git: 'git', uv: 'uv', node: 'node', ffmpeg: 'ffmpeg', espeak: 'espeak-ng' }
const LINUX_PKG: Record<string, string> = { git: 'git', node: 'nodejs npm', ffmpeg: 'ffmpeg', espeak: 'espeak-ng' }

/** Step texts. The app swaps them for another language (env.tx). */
export const PRE_TXT = {
  noWinget: (label: string) => `Falta o ${label} e não achei o winget. Instale o "Instalador de Aplicativo" pela Microsoft Store e rode de novo.`,
  docker: 'Abra o Docker Desktop uma vez antes de usar. Ele pode pedir para reiniciar o computador.',
  espeak: 'Falta o eSpeak NG, usado nas vozes em português. A página dele abre no navegador: baixe e instale o arquivo .msi.',
  before: (label: string) => `Instale o ${label} antes de usar.`,
  distro: (names: string) => `Instale ${names} pelo gerenciador de pacotes da sua distribuição.`,
  dockerLinux: 'Instale o Docker seguindo o guia da página que abre no navegador.',
}
export type PrereqTexts = typeof PRE_TXT
export const PRE_TX_EN: PrereqTexts = {
  noWinget: (label) => `${label} is missing and winget was not found. Install "App Installer" from the Microsoft Store and try again.`,
  docker: 'Open Docker Desktop once before using it. It may ask you to restart the computer.',
  espeak: 'eSpeak NG is missing (used for some voices). Its page opens in your browser: download and install the .msi file.',
  before: (label) => `Install ${label} before using it.`,
  distro: (names) => `Install ${names} with your distribution's package manager.`,
  dockerLinux: 'Install Docker following the guide on the page that opens in your browser.',
}

export interface PrereqEnv {
  /** Says whether a program exists on the computer. */
  has: (cmd: string) => boolean
  isRoot?: boolean
  wantBrew?: boolean
  tx?: Partial<PrereqTexts>
}

const ps = (script: string) => ({ type: 'exec' as const, file: 'powershell', args: ['-NoProfile', '-ExecutionPolicy', 'ByPass', '-Command', script] })

/** Steps to install what is missing. */
export function prereqSteps(missing: readonly string[], os: OS, env: PrereqEnv, labels: Record<string, string> = PRE_LABELS): Step[] {
  const steps: Step[] = []
  const T = { ...PRE_TXT, ...(env.tx || {}) }
  const DOCKER_NOTE = T.docker
  const label = (id: string) => labels[id] || PRE_LABELS[id] || id
  // The label is the one of the id, or the ready text when the step covers several (the single Linux command).
  const manual = (id: string, text: string, itemLabel = label(id)) => steps.push({ type: 'msg', text, label: itemLabel, manual: true })
  if (os === 'win') {
    const hasWinget = env.has('winget')
    for (const id of missing) {
      if (WINGET[id]) {
        if (!hasWinget) manual(id, T.noWinget(label(id)))
        else steps.push({ type: 'exec', file: 'winget', args: ['install', '-e', '--id', WINGET[id], '--accept-source-agreements', '--accept-package-agreements'], label: label(id) })
        if (id === 'docker' && hasWinget) steps.push({ type: 'msg', text: DOCKER_NOTE, label: label(id) })
      } else if (id === 'uv') {
        // A package manager when there is one; otherwise the vendor's official installer (no hash: it changes with every release).
        if (hasWinget) steps.push({ type: 'exec', file: 'winget', args: ['install', '-e', '--id', 'astral-sh.uv', '--accept-source-agreements', '--accept-package-agreements'], label: label(id) })
        else steps.push({ ...ps('irm https://astral.sh/uv/install.ps1 | iex'), label: label(id) })
      }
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
  // Linux: official installers for uv and Claude Code; the rest through the package manager.
  const system = missing.filter((id) => LINUX_PKG[id])
  if (system.length) {
    const names = system.map((id) => label(id)).join(', ')
    const sudo = env.isRoot ? '' : 'sudo '
    const pkgs = env.has('brew') ? system.map((id) => BREW[id]).join(' ') : system.map((id) => LINUX_PKG[id]).join(' ')
    if (env.has('brew')) steps.push({ type: 'shell', cmd: `brew install ${pkgs}`, label: names })
    else if (!env.isRoot && !env.has('sudo')) manual(system[0]!, T.distro(names), names)
    else if (env.has('apt-get')) steps.push({ type: 'shell', cmd: `${sudo}apt-get update && ${sudo}apt-get install -y ${pkgs}`, label: names })
    else if (env.has('dnf')) steps.push({ type: 'shell', cmd: `${sudo}dnf install -y ${pkgs}`, label: names })
    else if (env.has('pacman')) steps.push({ type: 'shell', cmd: `${sudo}pacman -S --needed --noconfirm ${pkgs}`, label: names })
    else if (env.has('zypper')) steps.push({ type: 'shell', cmd: `${sudo}zypper install -y ${pkgs}`, label: names })
    else manual(system[0]!, T.distro(names), names)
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
