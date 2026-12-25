import type { ReactNode } from 'react'
import '@specialist-agent/brand/tokens.css'
import '@specialist-agent/brand/fonts.css'
import '../globals.css'
import { SiteRoot, siteMetadata, siteViewport } from '@/features/layout/SiteRoot'

export const metadata = siteMetadata('en')

export const viewport = siteViewport

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteRoot lang="en">{children}</SiteRoot>
}
