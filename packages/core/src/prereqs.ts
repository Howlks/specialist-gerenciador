// O que precisa estar no computador antes (Git, uv, Node.js...): quais faltam e como instalar.
import type { CatalogItem, OS, Step } from './types.ts'

export const PRE_ORDER = ['git', 'uv', 'node', 'ffmpeg', 'espeak', 'docker', 'claude'] as const
export const PRE_LABELS: Record<string, string> = { git: 'Git', uv: 'uv (Python)', node: 'Node.js', ffmpeg: 'FFmpeg', espeak: 'eSpeak NG', docker: 'Docker Desktop', claude: 'Claude Code' }
/** Programa que mostra se o pré-requisito está instalado. */
export const PRE_BIN: Record<string, string> = { git: 'git', uv: 'uv', node: 'node', ffmpeg: 'ffmpeg', espeak: 'espeak-ng', docker: 'docker', claude: 'claude' }

const ORDER: readonly string[] = PRE_ORDER

/** Só conta o que é preciso para os itens que têm versão para este sistema. */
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

/** Textos dos passos. O app troca por outro idioma (env.tx). */
export const PRE_TXT = {
  noWinget: (label: string) => `Falta o ${label} e não achei o winget. Instale o "Instalador de Aplicativo" pela Microsoft Store e rode de novo.`,
  docker: 'Abra o Docker Desktop uma vez antes de usar. Ele pode pedir para reiniciar o computador.',
  espeak: 'Falta o eSpeak NG, usado nas vozes em português. Abri a página: baixe e instale o arquivo .msi.',
  before: (label: string) => `Instale o ${label} antes de usar.`,
  distro: (names: string) => `Instale ${names} pelo gerenciador de pacotes da sua distribuição.`,
  dockerLinux: 'Instale o Docker seguindo o guia da página que abri.',
}
export type PrereqTexts = typeof PRE_TXT

export interface PrereqEnv {
  /** Diz se um programa existe no computador. */
  has: (cmd: string) => boolean
  isRoot?: boolean
  wantBrew?: boolean
  tx?: Partial<PrereqTexts>
}

const ps = (script: string) => ({ type: 'exec' as const, file: 'powershell', args: ['-NoProfile', '-ExecutionPolicy', 'ByPass', '-Command', script] })

/** Passos para instalar o que falta. */
export function prereqSteps(missing: readonly string[], os: OS, env: PrereqEnv, labels: Record<string, string> = PRE_LABELS): Step[] {
  const steps: Step[] = []
  const T = { ...PRE_TXT, ...(env.tx || {}) }
  const DOCKER_NOTE = T.docker
  const label = (id: string) => labels[id] || PRE_LABELS[id] || id
  // O rótulo é o do id, ou o texto pronto quando o passo cobre vários (o comando único do Linux).
  const manual = (id: string, text: string, rotulo = label(id)) => steps.push({ type: 'msg', text, label: rotulo, manual: true })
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
