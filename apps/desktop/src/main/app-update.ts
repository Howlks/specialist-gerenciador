// Atualização do próprio app pelo GitHub Releases (provedor genérico do electron-updater).
// Windows (NSIS) e Linux (AppImage): baixa em segundo plano só o que mudou e pede para reiniciar.
// Mac (assinatura ad-hoc, o Squirrel não aceita) e Linux fora do AppImage: lê o mesmo feed e só abre o download no clique.
// Instalado pela Microsoft Store: quem atualiza é a loja, então o app não procura nada.
import electronUpdater from 'electron-updater'
import type { AppUpdateState, OS } from '../shared/types'
import { cmpVersion } from './status'

export const FEED_URL = 'https://github.com/HerbertJulio/specialist-agent/releases/latest/download'
const EVERY = 6 * 3600e3
const FIRST_CHECK = 10e3

/**
 * Lê "version" e o arquivo de instalação (.dmg ou .AppImage) de um latest-*.yml do electron-builder.
 * O Mac tem um .dmg por tipo de chip (arm64 e x64): fica com o do processador deste computador.
 */
export function parseLatestYml(text: string, ext: string, arch = ''): { version: string; file: string } | null {
  const version = /^version:\s*['"]?([^'"\s]+)/m.exec(text)?.[1]
  const files = [...text.matchAll(/^\s*(?:-\s*url|path):\s*['"]?([^'"\s]+)/gm)].map((m) => m[1]!)
  const doTipo = files.filter((f) => f.toLowerCase().endsWith(ext.toLowerCase()))
  const file = (arch && doTipo.find((f) => f.toLowerCase().includes(`-${arch.toLowerCase()}.`))) || doTipo[0]
  return version && file ? { version, file } : null
}

interface Deps {
  os: OS
  packaged: boolean
  version: string
  auto: () => boolean
  appImage: boolean
  /** Instalado pela Microsoft Store (process.windowsStore). */
  store: boolean
  /** process.arch, para escolher o .dmg certo no Mac. */
  arch: string
  fetchText: (url: string) => Promise<string | null>
  openExternal: (url: string) => unknown
  emit: (s: AppUpdateState) => void
  onReady?: (version: string) => void
}

export type AppUpdate = ReturnType<typeof createAppUpdate>

export function createAppUpdate(d: Deps) {
  const manual = d.os === 'mac' || (d.os === 'linux' && !d.appImage)
  let state: AppUpdateState = { status: 'idle', version: null, percent: null, manual, store: d.store }
  let manualUrl: string | null = null
  let timer: ReturnType<typeof setInterval> | null = null
  const set = (patch: Partial<AppUpdateState>) => {
    state = { ...state, ...patch }
    d.emit(state)
    return state
  }

  // Só toca no autoUpdater (que cria o atualizador do sistema) quando ele é usado de verdade.
  function updater() {
    const u = electronUpdater.autoUpdater
    u.logger = null
    u.autoDownload = d.auto()
    u.autoInstallOnAppQuit = d.auto()
    // O GitHub não aceita vários intervalos num pedido só. Com um intervalo por pedido, a atualização baixa
    // só os pedaços que mudaram (pelo .blockmap) em vez do instalador inteiro.
    u.setFeedURL({ provider: 'generic', url: FEED_URL, useMultipleRangeRequest: false })
    return u
  }

  let wired = false
  function wire() {
    if (wired) return
    wired = true
    const u = updater()
    u.on('checking-for-update', () => set({ status: 'checking' }))
    u.on('update-not-available', () => set({ status: 'latest', version: null, percent: null }))
    u.on('update-available', (info) => set({ status: u.autoDownload ? 'downloading' : 'available', version: info.version, percent: null }))
    u.on('download-progress', (p) => set({ status: 'downloading', percent: Math.round(p.percent) }))
    u.on('update-downloaded', (info) => {
      set({ status: 'ready', version: info.version, percent: 100 })
      d.onReady?.(info.version)
    })
    u.on('error', () => set({ status: state.status === 'downloading' ? 'error' : 'idle', percent: null }))
  }

  async function checkManual() {
    const ext = d.os === 'mac' ? '.dmg' : '.AppImage'
    const text = await d.fetchText(`${FEED_URL}/${d.os === 'mac' ? 'latest-mac.yml' : 'latest-linux.yml'}`)
    const latest = text ? parseLatestYml(text, ext, d.arch) : null
    if (!latest) return set({ status: 'idle' })
    if (cmpVersion(latest.version, d.version) <= 0) return set({ status: 'latest', version: null })
    manualUrl = `${FEED_URL}/${encodeURIComponent(latest.file)}`
    return set({ status: 'available', version: latest.version })
  }

  async function check(): Promise<AppUpdateState> {
    if (!d.packaged || d.store || state.status === 'downloading' || state.status === 'ready') return state
    if (manual) {
      set({ status: 'checking' })
      return checkManual().catch(() => set({ status: 'idle' }))
    }
    wire()
    const u = updater()
    await u.checkForUpdates().catch(() => set({ status: 'idle' }))
    return state
  }

  return {
    get: () => state,
    check,
    start() {
      if (!d.packaged || d.store || timer) return
      setTimeout(() => void check(), FIRST_CHECK)
      timer = setInterval(() => void check(), EVERY)
    },
    /** "Atualizar sozinho" mudou: vale para a próxima busca (e baixa já se houver versão esperando). */
    setAuto(on: boolean) {
      if (manual || !wired) return
      const u = updater()
      if (on && state.status === 'available') void u.downloadUpdate().catch(() => set({ status: 'error' }))
    },
    async download(): Promise<AppUpdateState> {
      if (manual || state.status !== 'available') return state
      set({ status: 'downloading', percent: 0 })
      await updater().downloadUpdate().catch(() => set({ status: 'error' }))
      return state
    },
    /** Reiniciar e atualizar; no Mac (ou fora do AppImage), abre o download no navegador. */
    install(): boolean {
      if (manual) {
        if (state.status === 'available' && manualUrl) d.openExternal(manualUrl)
        return !!manualUrl
      }
      if (state.status !== 'ready') return false
      setImmediate(() => electronUpdater.autoUpdater.quitAndInstall(true, true))
      return true
    },
  }
}
