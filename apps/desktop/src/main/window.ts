// A janela do app: tamanho, barra de título de cada sistema, tema e links sempre no navegador.
import { BrowserWindow, nativeTheme, shell } from 'electron'
import { join } from 'node:path'
import type { OS, Theme } from '../shared/types'

/** Só abre fora do app endereços da web (e a lista de programas do Windows). */
export function openUrl(url: string, os: OS) {
  try {
    const u = new URL(url)
    if (u.protocol === 'https:' || u.protocol === 'http:' || (os === 'win' && u.href === 'ms-settings:appsfeatures')) void shell.openExternal(u.href)
  } catch {
    // endereço inválido: não abre nada
  }
}

export function themeColors(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'auto' && nativeTheme.shouldUseDarkColors)
  return dark ? { bg: '#121417', fg: '#e8eaed' } : { bg: '#f3f3f0', fg: '#17191c' }
}

export function applyTheme(win: BrowserWindow | null, theme: Theme, os: OS) {
  nativeTheme.themeSource = theme === 'auto' ? 'system' : theme
  if (win && !win.isDestroyed() && os === 'win') {
    const c = themeColors(theme)
    try {
      win.setTitleBarOverlay({ color: c.bg, symbolColor: c.fg })
    } catch {
      // sem barra sobreposta (versões antigas do Windows)
    }
  }
}

interface WindowOptions {
  os: OS
  theme: Theme
  here: string
  icon?: string
}

export function createWindow({ os, theme, here, icon }: WindowOptions) {
  const c = themeColors(theme)
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 620,
    show: false,
    title: 'Specialist Agent',
    backgroundColor: c.bg,
    icon: os === 'linux' ? icon : undefined,
    titleBarStyle: os === 'mac' ? 'hiddenInset' : os === 'win' ? 'hidden' : 'default',
    titleBarOverlay: os === 'win' ? { color: c.bg, symbolColor: c.fg, height: 44 } : undefined,
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: { preload: join(here, '..', 'preload', 'index.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  })
  win.setMenuBarVisibility(false)
  win.webContents.setWindowOpenHandler(({ url }) => {
    openUrl(url, os)
    return { action: 'deny' }
  })
  const devUrl = process.env.ELECTRON_RENDERER_URL
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('file://') || (devUrl && url.startsWith(devUrl))) return
    e.preventDefault()
    openUrl(url, os)
  })
  win.once('ready-to-show', () => win.show())
  if (devUrl) void win.loadURL(devUrl)
  else void win.loadFile(join(here, '..', 'renderer', 'index.html'))
  return win
}
