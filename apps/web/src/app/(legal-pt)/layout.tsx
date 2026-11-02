import type { ReactNode } from 'react'
import { RaizLegal } from '@/features/legal/RaizLegal'

export default function Layout({ children }: { children: ReactNode }) {
  return <RaizLegal lang="pt-BR">{children}</RaizLegal>
}
