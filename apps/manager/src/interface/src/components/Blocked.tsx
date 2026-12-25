// "Bloqueado pela curadoria" on what is installed (docs/specs/planned/security-phase-2.md R13): the item itself, or one that its
// connectors run under another name.
import { blockedReason, isBlocked } from '../lib/catalog'
import { useI18n, useUi } from '../state/context'
import { Tag } from './Badges'
import { Banner } from './Blocks'

/** The reason of the first blocked item among `ids`, or an empty text. */
function useBlocked(ids: readonly string[]): string {
  const { t, tx, lang } = useI18n()
  const m = useUi((s) => ids.map((id) => s.byId[id] ?? s.catalog.newer?.find((x) => x.id === id)).find(isBlocked))
  return m ? `${tx(m, 'name')}. ${blockedReason(m, t('security.label.blocked'), lang)}` : ''
}

export function BlockedTag({ ids }: { ids: readonly string[] }) {
  const { t } = useI18n()
  const why = useBlocked(ids)
  return why ? (
    <Tag tone="risk" title={why}>
      {t('security.label.blocked')}
    </Tag>
  ) : null
}

/** The same in words, in the drawer. */
export function BlockedNote({ ids }: { ids: readonly string[] }) {
  const why = useBlocked(ids)
  return why ? (
    <Banner tone="bad" icon="alert">
      {why}
    </Banner>
  ) : null
}
