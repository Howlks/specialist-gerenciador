// Atualização do app no Windows e no Linux: feed das Releases do GitHub, com um intervalo por pedido,
// para baixar só o que mudou entre as versões (o GitHub não responde a vários intervalos num pedido só).
import { expect, test, vi } from 'vitest'
import { createAppUpdate, FEED_URL } from '../../src/main/app-update'

const feeds = vi.hoisted(() => [] as unknown[])

vi.mock('electron-updater', () => {
  const handlers: Record<string, () => void> = {}
  const autoUpdater = {
    logger: null as unknown,
    autoDownload: false,
    autoInstallOnAppQuit: false,
    setFeedURL: (o: unknown) => void feeds.push(o),
    on: (ev: string, fn: () => void) => {
      handlers[ev] = fn
      return autoUpdater
    },
    checkForUpdates: async () => {
      handlers['update-not-available']?.()
      return null
    },
  }
  return { default: { autoUpdater } }
})

test('no Windows, procura nas Releases e baixa só os pedaços que mudaram', async () => {
  const upd = createAppUpdate({
    os: 'win', packaged: true, version: '3.1.0', auto: () => true, appImage: false, store: false, arch: 'x64',
    fetchText: async () => null,
    openExternal: () => undefined,
    emit: () => undefined,
  })
  expect((await upd.check()).status).toBe('latest')
  expect(feeds.at(-1)).toEqual({ provider: 'generic', url: FEED_URL, useMultipleRangeRequest: false })
})
