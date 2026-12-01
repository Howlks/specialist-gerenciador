import type { ReactNode } from 'react'
import { LegalRoot } from '@/features/legal/LegalRoot'

export default function Layout({ children }: { children: ReactNode }) {
  return <LegalRoot lang="pt-BR">{children}</LegalRoot>
}
