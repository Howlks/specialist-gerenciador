// The Portuguese pages of the site, each the twin of one in (site) (site/language.md R17).
import type { ReactNode } from 'react'
import '@specialist-agent/brand/tokens.css'
import '@specialist-agent/brand/fonts.css'
import '../globals.css'
import { SiteRoot, siteMetadata, siteViewport } from '@/features/layout/SiteRoot'

export const metadata = siteMetadata('pt')

export const viewport = siteViewport

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteRoot lang="pt">{children}</SiteRoot>
}
