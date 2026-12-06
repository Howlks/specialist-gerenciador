'use client'
// The shared pack page (docs/specs/site/shared-pack.md): opens a setup code (?c=SA-...) as a pack, with each item's
// seal, and only adds it to the setup when the user accepts. The code stays only in the URL: no request, no storage.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { advancedItem, itemById, itemColor, type Item } from '@/lib/catalog'
import { readCode, type ReadCode } from '@/lib/codes'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useMounted } from '@/lib/useMounted'
import { Button } from '@/components/Button'
import { Notice } from '@/components/Notice'
import { SectionHeader } from '@/components/Section'
import { Tag } from '@/components/Tag'
import { AdvancedSetupNotice } from '../advanced/AdvancedNotice'
import { OpenFromDrive } from '../drive/DriveButtons'
import { useDrawer } from '../drawer/DrawerProvider'
import { VerdictRow } from '../my-pc/VerdictRow'
import { useVerdict } from '../my-pc/usePC'
import { packVerdict } from '../my-pc/verdict'
import { SecuritySeal } from '../security/SecuritySeal'
import { securityLevel } from '../security/security'
import { resolveSetup } from '../setup/resolve'
import { useSetupActions } from '../setup/useSetup'
import { ImportCode } from './ImportCode'
import s from './ReceivedPack.module.css'

/** The page's code: `c`, or `setup` while the link handler has not rewritten the URL yet (R6). */
export function codeInUrl(search: string): string {
  const p = new URLSearchParams(search)
  return (p.get('c') ?? p.get('setup') ?? '').trim()
}

/** The code came from a computer of the person's own account (`from=pc`, account-page.md R8): nobody sent it (R11). */
export const fromOwnPc = (search: string): boolean => new URLSearchParams(search).get('from') === 'pc'

const isRisk = (m: Item) => securityLevel(m) === 'risco'

/** Splits the items: those at `risco`, or that need one at `risco`, stay out (R4). */
export function splitByRisk(items: readonly Item[]): { accepted: Item[]; left: Item[] } {
  const needsRisk = (m: Item) => resolveSetup([m.id]).ids.some((id) => {
    const x = itemById(id)
    return !!x && isRisk(x)
  })
  const left = items.filter(needsRisk)
  return { accepted: items.filter((m) => !left.includes(m)), left }
}

function Row({ item, left }: { item: Item; left?: boolean }) {
  const T = useT()
  const { openItem } = useDrawer()
  return (
    <li className={[s.row, left && s.left].filter(Boolean).join(' ')} style={{ '--c': itemColor(item) } as CSSProperties}>
      <i className={s.dot} aria-hidden="true" />
      <div className={s.body}>
        <button type="button" className={s.name} onClick={() => openItem(item.id)}>
          {T.name(item)}
        </button>
        <small>{T.kindL(item.kind)}</small>
      </div>
      <div className={s.marks}>
        {securityLevel(item) ? <SecuritySeal item={item} /> : <span className={s.noSeal}>{T.t('rp.noSeal')}</span>}
        {advancedItem(item) && <Tag kind="advanced">{T.t('adv.tag')}</Tag>}
        {left && <Tag>{T.t('rp.leftOut')}</Tag>}
      </div>
    </li>
  )
}

function Preview({ ids, missing }: ReadCode) {
  const T = useT()
  const verdictOf = useVerdict()
  const { add } = useSetupActions()
  const [choice, setChoice] = useState<'' | 'added' | 'declined'>('')
  const result = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (choice) result.current?.focus()
  }, [choice])
  const items = ids.flatMap((id) => itemById(id) ?? [])
  const { accepted, left } = splitByRisk(items)
  const acceptedIds = accepted.map((m) => m.id)
  const resolved = resolveSetup(acceptedIds).ids.flatMap((id) => itemById(id) ?? [])
  const deps = resolved.filter((m) => !acceptedIds.includes(m.id))
  const k = packVerdict(resolved.map((m) => verdictOf(m).k))
  const accept = () => {
    add(acceptedIds, T.t('toast.setupLink'))
    setChoice('added')
  }
  return (
    <section className={s.card} aria-labelledby="rp-items">
      <h2 id="rp-items">{T.t('rp.itemsH')}</h2>
      <p className="note">{T.tn('rp.count', items.length)}</p>
      <ul className={s.list}>
        {items.map((m) => (
          <Row key={m.id} item={m} left={left.includes(m)} />
        ))}
      </ul>
      {deps.length > 0 && <p className="note">{T.tn('rp.deps', deps.length, { x: deps.map((m) => T.name(m)).join(', ') })}</p>}
      {missing.length > 0 && <p className="note">{T.tn('rp.missing', missing.length)}</p>}
      {accepted.length > 0 && <VerdictRow k={k} text={T.t(`pk.${k}`)} />}
      <AdvancedSetupNotice items={resolved} text="rp.adv" />
      {left.length > 0 && <Notice kind="no">{T.tn('rp.risk', left.length)}</Notice>}
      {choice && (
        // The buttons that were clicked go away: the result takes the focus, so the keyboard and screen readers follow it.
        <p className={s.done} tabIndex={-1} ref={result}>
          {T.t(choice === 'added' ? 'rp.added' : 'rp.declined')}{' '}
          <Link className="link" href="/setup">
            {T.t('rp.goSetup')}
          </Link>
        </p>
      )}
      {choice === 'added' ? null : accepted.length ? (
        <>
          {/* After "Agora não" the add button stays, so the user can change their mind. */}
          <div className="row-btns">
            <Button variant="pri" icon="plug" onClick={accept}>
              {T.t('rp.add')}
            </Button>
            {!choice && <Button onClick={() => setChoice('declined')}>{T.t('rp.decline')}</Button>}
          </div>
          <p className="note">{T.t('rp.note')}</p>
        </>
      ) : (
        <p className={s.done}>{T.t('rp.allRisk')}</p>
      )}
    </section>
  )
}

export function ReceivedPack() {
  const T = useT()
  const mounted = useMounted()
  // A code pasted here replaces the URL's; before mounting there is no URL to read (the HTML has no code).
  const [pasted, setPasted] = useState<string | null>(null)
  const code = pasted ?? (mounted ? codeInUrl(location.search) : null)
  const open = (c: string) => {
    const u = new URL(location.href)
    u.searchParams.delete('setup')
    // A pasted code is not the computer's any more (R11).
    u.searchParams.delete('from')
    u.searchParams.set('c', c)
    history.replaceState(history.state, '', u.pathname + u.search + u.hash)
    setPasted(c)
  }
  const read = code ? readCode(code) : null
  const own = pasted === null && mounted && fromOwnPc(location.search) && !!read?.ids.length
  return (
    <div className="screen">
      <SectionHeader
        title={T.t(own ? 'rp.pcTitle' : 'rp.title')}
        sub={code === null ? undefined : T.t(own ? 'rp.pcSub' : read?.ids.length ? 'rp.sub' : 'rp.emptySub')}
        primary
      />
      {code === null ? null : read?.ids.length ? (
        <Preview key={code} {...read} />
      ) : (
        <div className={s.paste}>
          {code && (
            <Notice kind="no">
              {T.t('import.bad')}
              {read?.missing.length ? ' ' + T.tn('rp.missing', read.missing.length) : ''}
            </Notice>
          )}
          <ImportCode onCode={open} button={T.t('rp.see')} />
          {/* A code from a Drive file opens here like a pasted one (site/drive-share.md R6). */}
          <OpenFromDrive onCode={open} />
        </div>
      )}
    </div>
  )
}
