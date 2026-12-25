// Common test pieces: translator, sample PC and the screens with every site state.
import { createElement, type ReactNode } from 'react'
import { buildPublicConfig, type PublicConfig } from '@/lib/config'
import { ConfigProvider } from '@/lib/config-context'
import type { PC } from '@/lib/state'
import { LanguageProvider } from '@/lib/i18n/LanguageProvider'
import { createTranslator } from '@/lib/i18n/translate'
import { ToastProvider } from '@/components/Toast'
import { AccountProvider } from '@/features/account/AccountProvider'
import { DrawerProvider } from '@/features/drawer/DrawerProvider'
import { WindowsProvider } from '@/features/windows/WindowsProvider'

export const PT = createTranslator('pt', Date.parse('2026-11-02T12:00:00Z'))
export const EN = createTranslator('en', Date.parse('2026-11-02T12:00:00Z'))
export const pc = (p: Partial<PC>): PC => ({ os: '', brand: '', vram: '', ram: '', gpu: '', lap: 0, note: '', src: 'manual', ...p })

/** `address: 'pt'` is a page under /pt (site/language.md R17). */
export function Providers({ children, config = buildPublicConfig({}), address }: { children: ReactNode; config?: PublicConfig; address?: 'pt' }) {
  const layers = [DrawerProvider, AccountProvider, WindowsProvider, ToastProvider]
  const inside = layers.reduce<ReactNode>((child, Layer) => createElement(Layer, null, child), children)
  return createElement(ConfigProvider, { config }, createElement(LanguageProvider, { initialNow: Date.now(), address }, inside))
}
