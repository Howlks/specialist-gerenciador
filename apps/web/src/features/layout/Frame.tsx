'use client'
// Everything that wraps the site pages: shared state, top, footer, ruler, drawer and windows.
import type { ReactNode } from 'react'
import type { PublicConfig } from '@/lib/config'
import { ConfigProvider } from '@/lib/config-context'
import { LanguageProvider } from '@/lib/i18n/LanguageProvider'
import { ToastProvider } from '@/components/Toast'
import { AppDialog } from '../app/AppDialog'
import { SupportDialog } from '../support/SupportDialog'
import { AccountProvider } from '../account/AccountProvider'
import { ItemDrawer } from '../drawer/ItemDrawer'
import { DrawerProvider } from '../drawer/DrawerProvider'
import { WindowsProvider } from '../windows/WindowsProvider'
import { PCDialog } from '../my-pc/PCDialog'
import { LiabilityTermsDialog } from '../terms/LiabilityTerms'
import { TopNotice } from './TopNotice'
import { Header } from './Header'
import { UrlEffects } from './UrlEffects'
import { Ruler } from './Ruler'
import { Footer } from './Footer'
import { PageTitle } from './PageTitle'

interface Props {
  config: PublicConfig
  agoraInicial: number
  children: ReactNode
}

export function Frame({ config, agoraInicial, children }: Props) {
  return (
    <ConfigProvider config={config}>
      <LanguageProvider agoraInicial={agoraInicial}>
        <ToastProvider>
          <WindowsProvider>
            <AccountProvider>
              <DrawerProvider>
                <UrlEffects />
                <PageTitle />
                <TopNotice />
                <Header />
                <main className="gutter principal">
                  <div className="wrap">{children}</div>
                </main>
                <Footer />
                <Ruler />
                <ItemDrawer />
                <PCDialog />
                <SupportDialog />
                <LiabilityTermsDialog />
                <AppDialog />
              </DrawerProvider>
            </AccountProvider>
          </WindowsProvider>
        </ToastProvider>
      </LanguageProvider>
    </ConfigProvider>
  )
}
