'use client'
// The reference setup block (core/reference-setups.md R9, R10): curation's summary, the source as a link that opens only on
// the click, the day it was checked, what the catalog lacks, the fixed note and, after 180 days, the stale warning.
// Nothing from the source is fetched: no image, favicon, frame or request; the link is plain text until clicked.
import { useEffect, useState } from 'react'
import { referenceOfPack } from '@specialist-agent/core/reference-setup'
import type { Pack } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { Icon } from '@/components/Icon'
import s from './PackCard.module.css'

/** Today's date, read only after the page opens: the static HTML has no stale warning, so it never mismatches. */
function useToday(): Date | null {
  const [today, setToday] = useState<Date | null>(null)
  useEffect(() => setToday(new Date()), [])
  return today
}

export function ReferenceSource({ pack }: { pack: Pack }) {
  const T = useT()
  const today = useToday()
  const ref = referenceOfPack(pack, T.lang, today ?? pack.source?.checked ?? new Date(0))
  if (!ref) return null
  return (
    <section className={s.reference} data-reference="" aria-label={T.t('ref.tag')}>
      {ref.summary && <p className={s.refSummary}>{ref.summary}</p>}
      <p className="note">
        <Rich
          text={T.t('ref.source')}
          parts={{
            x: (
              <a className="link" href={ref.url} target="_blank" rel="noopener noreferrer">
                {ref.author}, {ref.title ?? ref.host}
                <Icon name="ext" />
                <span className="sr"> ({T.t('ref.newTab')})</span>
              </a>
            ),
          }}
        />
      </p>
      <p className="note">{T.t('ref.checked', { d: T.data(ref.checked) })}</p>
      {ref.missing.length > 0 && <p className="note">{T.t('ref.missing', { x: ref.missing.join(', ') })}</p>}
      {ref.stale && (
        <p className={`note ${s.refStale}`} data-stale="">
          {T.t('ref.stale')}
        </p>
      )}
      <p className={`note ${s.refNote}`}>{T.t('ref.note')}</p>
    </section>
  )
}
