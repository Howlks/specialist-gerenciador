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
import { MAIN_ID, SkipLink } from './SkipLink'
import { BackToTop } from './BackToTop'
import { CompareBar } from '../compare/CompareBar'

interface Props {
  config: PublicConfig
  initialNow: number
  /** 'pt' on the pages under /pt, which are always in Portuguese (site/language.md R17). */
  address?: 'pt' | ''
  /** There is a published newsletter: the footer links to the list (site/newsletter.md R9). */
  newsletter?: boolean
  /** There is a published ecosystem report: the footer links to the list (operations/ecosystem-report.md R7). */
  report?: boolean
  children: ReactNode
}

export function Frame({ config, initialNow, address = '', newsletter, report, children }: Props) {
  return (
    <ConfigProvider config={config}>
      <LanguageProvider initialNow={initialNow} address={address}>
        <ToastProvider>
          <WindowsProvider>
            <AccountProvider>
              <DrawerProvider>
                {/* First in the tab order: goes past the header (site/site-header.md R9). */}
                <SkipLink />
                <UrlEffects />
                <PageTitle />
                <TopNotice />
                <Header />
                <main id={MAIN_ID} tabIndex={-1} className="gutter page-main">
                  <div className="wrap">{children}</div>
                </main>
                <CompareBar />
                <Footer newsletter={newsletter} report={report} />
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
