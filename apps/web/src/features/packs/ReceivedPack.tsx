'use client'
// The shared pack page (docs/specs/site/shared-pack.md): opens a setup code (?c=SA-...) as a pack, with each item's
// seal, and only adds it to the setup when the user accepts. The code stays only in the URL: no request, no storage.
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import Link from '@/components/SiteLink'
import { useSiteRouter } from '@/lib/i18n/site-path'
import { encodeProfile } from '@specialist-agent/core/codes'
import { advancedItem, itemById, itemColor, type Item } from '@/lib/catalog'
import { readCode, setupCode, type ReadCode } from '@/lib/codes'
import { useConfig } from '@/lib/config-context'
import { copy } from '@/lib/external-scripts'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Notice } from '@/components/Notice'
import { SectionHeader } from '@/components/Section'
import { Tag } from '@/components/Tag'
import { useToast } from '@/components/Toast'
import { AdvancedSetupNotice } from '../advanced/AdvancedNotice'
import { AppCard } from '../app/AppCard'
import { InstallWithAI } from '../app/InstallWithAI'
import { OpenFromDrive } from '../drive/DriveButtons'
import { useDrawer } from '../drawer/DrawerProvider'
import { VerdictRow } from '../my-pc/VerdictRow'
import { useVerdict } from '../my-pc/usePC'
import { packVerdict } from '../my-pc/verdict'
import { ReceivedProfile } from '../profiles/ReceivedProfile'
import { SecuritySeal } from '../security/SecuritySeal'
import { isBlocked, securityLevel } from '../security/security'
import { resolveSetup } from '../setup/resolve'
import { useSetupActions } from '../setup/useSetup'
import { nameInUrl, packLinkOf } from '../share/pack-link'
import { ShareRow } from '../share/ShareRow'
import { ImportCode, isProfileCode, readProfileCode } from './ImportCode'
import s from './ReceivedPack.module.css'

/** The page's code: `c`, or `setup` while the link handler has not rewritten the URL yet (R6). */
export function codeInUrl(search: string): string {
  const p = new URLSearchParams(search)
  return (p.get('c') ?? p.get('setup') ?? '').trim()
}

/** The code came from a computer of the person's own account (`from=pc`, account-page.md R8): nobody sent it (R11). */
export const fromOwnPc = (search: string): boolean => new URLSearchParams(search).get('from') === 'pc'

const subscribeUrl = (f: () => void) => {
  window.addEventListener('popstate', f)
  return () => window.removeEventListener('popstate', f)
}

/**
 * The page's query; null in the generated HTML. A link inside the site renders this page before the router writes the
 * new URL, so the query is subscribed to, not only read: React reads it again once the page is in place.
 */
const useSearch = () => useSyncExternalStore(subscribeUrl, () => location.search, () => null)

/** An item at the seal Risco, or one curation blocked: neither goes in through someone else's code. */
const isRisk = (m: Item) => securityLevel(m) === 'risk' || isBlocked(m)

/** Splits the items: those at `risk`, or that need one at `risk`, stay out (R4). */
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

/** A line to copy, with its button; the text can also be selected by hand. */
function CopyLine({ text, label, button }: { text: string; label: string; button: string }) {
  const T = useT()
  const notify = useToast()
  const field = useRef<HTMLPreElement>(null)
  const run = async () => {
    const r = await copy(text, field.current)
    notify(T.t(r === 'ok' ? 'copy.ok' : r === 'selecionado' ? 'copy.sel' : 'copy.fail'))
  }
  return (
    <div className={s.copyLine}>
      <pre ref={field} className={s.cmd} tabIndex={0} aria-label={label}>
        {text}
      </pre>
      <Button size="sm" icon="copy" onClick={() => void run()}>
        {button}
      </Button>
    </div>
  )
}

/** The path for the visitor's AI, item by item, then one terminal command for the whole pack (R13). */
function InstallPack({ items }: { items: readonly Item[] }) {
  const T = useT()
  const { npm } = useConfig()
  const ids = items.map((m) => m.id)
  return (
    <section className={s.card} aria-labelledby="rp-install">
      <h2 id="rp-install">{T.t('rp.installH')}</h2>
      <InstallWithAI items={items} level={3} manager={<AppCard ids={ids} />} />
      {npm.version && (
        <div className={s.terminal}>
          <p className="note">{T.t('rp.termNote')}</p>
          <CopyLine text={`npx specialist-agent install ${setupCode(ids)}`} label={T.t('rp.termAria')} button={T.t('rp.termCopy')} />
        </div>
      )}
    </section>
  )
}

/** The link of this page again, the code and the networks (R14). `title` is for the shared text only. */
function PassOn({ code, name = '', title = name }: { code: string; name?: string; title?: string }) {
  const T = useT()
  const link = packLinkOf(code, location.origin, name)
  return (
    <section className={s.card} aria-labelledby="rp-share">
      <h2 id="rp-share">{T.t('rp.shareH')}</h2>
      <p className="note">{T.t('rp.shareSub')}</p>
      <CopyLine text={link} label={T.t('share.link')} button={T.t('share.copyLink')} />
      <CopyLine text={code} label={T.t('rp.codeAria')} button={T.t('rp.codeCopy')} />
      <ShareRow url={link} name={title || T.t('rp.aPack')} />
    </section>
  )
}

function Preview({ ids, missing }: ReadCode) {
  const T = useT()
  const router = useSiteRouter()
  const verdictOf = useVerdict()
  const { setup } = useAppState()
  const { add, replaceAll } = useSetupActions()
  const notify = useToast()
  const [choice, setChoice] = useState<'' | 'added' | 'declined'>('')
  const [asking, setAsking] = useState(false)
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
  // "Make it mine": the pack takes the place of the setup, which the user must confirm when there is one (R12).
  const makeMine = () => {
    replaceAll(acceptedIds)
    notify(T.t('rp.mineDone'))
    router.push('/setup')
  }
  return (
    <>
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
            <Button icon="sliders" onClick={() => (setup.length ? setAsking(true) : makeMine())}>
              {T.t('rp.mine')}
            </Button>
            {!choice && <Button onClick={() => setChoice('declined')}>{T.t('rp.decline')}</Button>}
          </div>
          {asking && (
            <div className={s.ask} role="alert">
              <p>{T.tn('rp.mineQ', setup.length)}</p>
              <div className="row-btns">
                <Button size="sm" variant="pri" onClick={makeMine}>
                  {T.t('rp.mineYes')}
                </Button>
                <Button size="sm" onClick={() => setAsking(false)}>
                  {T.t('rp.decline')}
                </Button>
              </div>
            </div>
          )}
          <p className="note">{T.t('rp.note')}</p>
        </>
      ) : (
        <p className={s.done}>{T.t('rp.allRisk')}</p>
      )}
    </section>
    {accepted.length > 0 && <InstallPack items={resolved} />}
    </>
  )
}

export function ReceivedPack() {
  const T = useT()
  const search = useSearch()
  // A code pasted here replaces the URL's; before mounting there is no URL to read (the HTML has no code).
  const [pasted, setPasted] = useState<string | null>(null)
  const code = pasted ?? (search === null ? null : codeInUrl(search))
  const open = (c: string) => {
    const u = new URL(location.href)
    u.searchParams.delete('setup')
    // A pasted code is not the computer's any more (R11), nor does it have the name of the one before.
    u.searchParams.delete('from')
    u.searchParams.delete('n')
    if (c) u.searchParams.set('c', c)
    else u.searchParams.delete('c')
    history.replaceState(history.state, '', u.pathname + u.search + u.hash)
    setPasted(c)
  }
  // A profile code opens the profile, with its own command: a profile is imported, never put in the setup.
  const received = code && isProfileCode(code) ? readProfileCode(code) : null
  const profile = received && 'profile' in received ? received.profile : undefined
  const read = code && !received ? readCode(code) : null
  const own = pasted === null && search !== null && fromOwnPc(search) && !!read?.ids.length
  const name = pasted === null && search !== null ? nameInUrl(search) : ''
  const sub = own ? 'rp.pcSub' : profile ? 'pf.sharedSub' : read?.ids.length ? 'rp.sub' : 'rp.emptySub'
  return (
    <div className="screen" data-filling={code === null ? '' : undefined}>
      <SectionHeader title={T.t(own ? 'rp.pcTitle' : profile ? 'pf.sharedTitle' : 'rp.title')} sub={code === null ? undefined : T.t(sub)} primary />
      {/* The name is the sender's text: plain, short and said to be theirs (R12). */}
      {name && !own && !!read?.ids.length && <p className={s.sentName}>{T.t('rp.named', { x: name })}</p>}
      {code === null ? null : profile ? (
        <>
          <ReceivedProfile profile={profile} onClose={() => open('')} />
          <div className={s.stack}>
            {/* The profile's name is inside its code: the link carries no other. */}
            <PassOn code={encodeProfile(profile)} title={profile.name} />
          </div>
        </>
      ) : read?.ids.length ? (
        <div className={s.stack}>
          <Preview key={code} {...read} />
          {!own && <PassOn code={setupCode(read.ids)} name={name} />}
          <div className="row-btns">
            <button type="button" className="link" onClick={() => open('')}>
              {T.t('rp.other')}
            </button>
          </div>
        </div>
      ) : (
        <div className={s.paste}>
          {code && (
            <Notice kind="no">
              {T.t(received && 'error' in received && received.error ? received.error : 'import.bad')}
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
