'use client'
// Enabling and disabling My setup items, with the warnings.
import { useMemo } from 'react'
import { itemById } from '@/lib/catalog'
import { changeState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useToast } from '@/components/Toast'
import { isBlocked } from '../security/security'

export function useSetupActions() {
  const T = useT()
  const notify = useToast()
  return useMemo(() => {
    const toggle = (id: string) => {
      const m = itemById(id)
      if (!m) return
      changeState((e) => {
        if (e.setup.includes(id)) {
          notify(T.t('toast.out', { x: T.name(m) }))
          return { ...e, setup: e.setup.filter((x) => x !== id) }
        }
        // Curation blocked it (security-phase-2 R13): it does not go in. The button is already disabled.
        if (isBlocked(m)) return e
        const extra = m.deps.filter((d) => !e.setup.includes(d)).flatMap((d) => itemById(d) ?? [])
        notify(T.t('toast.in', { x: T.name(m) }) + (extra.length ? T.t('toast.with', { x: extra.map((d) => T.name(d)).join(T.t('ui.and')) }) : ''))
        return { ...e, setup: [...e.setup, id] }
      })
    }
    const add = (ids: readonly string[], label?: string) => {
      changeState((e) => {
        // A blocked item stays out (a pack, a setup code or a link that has one adds the rest).
        const added = ids.filter((id, ix) => itemById(id) && !isBlocked(itemById(id)) && !e.setup.includes(id) && ids.indexOf(id) === ix)
        notify(added.length ? T.tn('toast.many', added.length, { x: label || T.t('toast.pack') }) : T.t('toast.already'))
        return added.length ? { ...e, setup: [...e.setup, ...added] } : e
      })
    }
    const replaceAll = (ids: string[]) => changeState((e) => ({ ...e, setup: ids }))
    return { toggle, add, replaceAll }
  }, [T, notify])
}
