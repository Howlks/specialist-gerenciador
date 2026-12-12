'use client'
// Everything that wraps the site pages: shared state, top, footer, compare bar, ruler, drawer and windows.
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
import { BackToTop } from './BackToTop'
import { CompareBar } from '../compare/CompareBar'

interface Props {
  config: PublicConfig
  initialNow: number
  /** There is a published newsletter: the footer links to the list (site/newsletter.md R9). */
  newsletter?: boolean
  children: ReactNode
}

export function Frame({ config, initialNow, newsletter, children }: Props) {
  return (
    <ConfigProvider config={config}>
      <LanguageProvider initialNow={initialNow}>
        <ToastProvider>
          <WindowsProvider>
            <AccountProvider>
              <DrawerProvider>
                <UrlEffects />
                <PageTitle />
                <TopNotice />
                <Header />
                <main className="gutter page-main">
                  <div className="wrap">{children}</div>
                </main>
                <CompareBar />
                <Footer newsletter={newsletter} />
                <Ruler />
                <BackToTop />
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
