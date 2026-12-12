'use client'
// Why an item cannot go into the setup or be installed: curation blocked it (security-phase-2 R13), with its note.
import type { Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { blockedReason } from './security'

export function BlockedReason({ item, id }: { item: Item; id?: string }) {
  const T = useT()
  const text = blockedReason(item, T)
  if (!text) return null
  return (
    <p id={id} className="note" data-blocked="">
      {text}
    </p>
  )
}
