// The report of one item, /pt/security/<id> and /security/<id> (site/security-and-seals.md R20 to R23): what the analysis
// read (the full commit, the number of files and their hash) and its findings by layer, in the language of the route.
import type { Metadata } from 'next'
import { packagesText } from '@specialist-agent/core/package-provenance'
import { securityLayers } from '@specialist-agent/core/security-layers'
import { readingText, readingTip, readState } from '@specialist-agent/core/security-reading'
import type { Item, SecurityFinding } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import type { Language } from '@/lib/i18n/detect'
import { createTranslator, type Translator } from '@/lib/i18n/translate'
import { PAGES, reportLink } from '@/lib/pages'
import { itemRoute } from '@/lib/seo'
import { ptRoute } from '@/lib/site-path'
import { LegalShell } from '../legal/LegalShell'
import legal from '../legal/LegalLayout.module.css'
import { FindingList } from './FindingList'
import { labelOf, reviewNote, securityLevel, securityTip } from './security'
import s from './SecurityReport.module.css'

const COMMIT = /^[0-9a-f]{40}$/
const SHA256 = /^[0-9a-f]{64}$/
const REPO = /^[\w.-]+\/[\w.-]+$/

export function reportMetadata(item: Item, lang: Language): Metadata {
  const T = createTranslator(lang)
  const brand = publicConfig().brand
  const url = String(brand.url || '').replace(/\/$/, '')
  const name = T.name(item)
  return {
    title: `${T.t('security.rep.title', { n: name })} · ${brand.name}`,
    description: T.t('security.rep.desc', { n: name }),
    alternates: url
      ? { canonical: `${url}${reportLink(item.id, lang)}`, languages: { 'pt-BR': `${url}${reportLink(item.id, 'pt')}`, en: `${url}${reportLink(item.id, 'en')}`, 'x-default': `${url}${reportLink(item.id, 'pt')}` } }
      : undefined,
    icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/apple-touch-icon.png' },
  }
}

/** The summary with the date and whether curation reviewed it (R4), the label as text (it has no tooltip here) and the curation note (R21). */
function Summary({ item, T }: { item: Item; T: Translator }) {
  const level = securityLevel(item)
  const label = labelOf(item)
  const note = reviewNote(item, T)
  return (
    <>
      {level && (
        <p>
          <b>{T.t(`security.b.${level}`)}.</b> {securityTip(item, T)}
        </p>
      )}
      {label && label !== 'risk' && (
        <p data-label={label}>
          <b>{T.t(`security.label.${label}` as 'security.label.pinned')}.</b> {T.t(`security.labelTip.${label}` as 'security.labelTip.pinned')}
        </p>
      )}
      {note && (
        <p>
          <b>{T.t('security.revH')}.</b> {note}
        </p>
      )}
    </>
  )
}

/**
 * What was read (R21): the same block as the drawer's, then the released commit with its link and the hash of its files.
 * A commit read but not released yet says so. Each value only when the catalog has it.
 */
function Analyzed({ item, T }: { item: Item; T: Translator }) {
  const security = item.security as { commit?: unknown; filesSha256?: unknown }
  const { codeRead } = readState(security)
  const reading = readingText(security, T.lang)
  const commit = typeof security.commit === 'string' && COMMIT.test(security.commit) ? security.commit : ''
  const hash = commit && typeof security.filesSha256 === 'string' && SHA256.test(security.filesSha256) ? security.filesSha256 : ''
  return (
    <section aria-labelledby="read">
      <h2 id="read" className={s.h2}>
        {T.t('security.rep.readH')}
      </h2>
      {(reading || !codeRead) && <p>{reading ? reading.coverage : readingTip(security, T.lang)}</p>}
      {reading && reading.leftOut.length > 0 && (
        <>
          <p>{reading.leftOutTitle}</p>
          <ul>
            {reading.leftOut.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      )}
      {reading?.source && <p>{reading.source}</p>}
      {!commit && codeRead && <p className={s.muted}>{T.t('security.rep.notReleased')}</p>}
      {commit && (
        <dl className={s.facts}>
          <dt>{T.t('security.rep.commit')}</dt>
          <dd>
            {REPO.test(item.repo) ? (
              <a href={`https://github.com/${item.repo}/tree/${commit}`}>
                <code>{commit}</code> <span className={s.where}>({T.t('security.rep.onGitHub')})</span>
              </a>
            ) : (
              <code>{commit}</code>
            )}
          </dd>
          {hash && (
            <>
              <dt>{T.t('security.rep.hash')}</dt>
              <dd>
                <code>{hash}</code>
                <span className={s.note}>{T.t('security.rep.hashD')}</span>
              </dd>
            </>
          )}
        </dl>
      )}
      {reading && (
        <details>
          <summary>{reading.neverTitle}</summary>
          <ul>
            {reading.never.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

/**
 * The layers of the core, each checked or not, with its findings or "Nenhum aviso" (R22, R23). A layer of the code that
 * was not read this time can still carry the findings of an earlier reading: it says so.
 */
function Layers({ item, T }: { item: Item; T: Translator }) {
  const layers = securityLayers<SecurityFinding>(item)
  if (!layers) return null
  const packages = packagesText(item.security?.packages, item.repo, T.lang)
  // The block above already says it, with the commit.
  const saidAbove = readState(item.security).earlier !== null
  return (
    <section aria-labelledby="layers">
      <h2 id="layers" className={s.h2}>
        {T.t('security.rep.layersH')}
      </h2>
      {layers.map((l) => (
        <div key={l.id} className={s.layer} data-layer={l.id} data-read={String(l.read)}>
          <h3 className={s.h3}>{T.t(`security.rep.l.${l.id}`)}</h3>
          <p className={s.state}>
            <b className={l.read ? s.read : s.notRead}>{T.t(l.read ? 'security.rep.read' : 'security.rep.notRead')}</b> {T.t(`security.rep.ld.${l.id}`)}
            {!saidAbove && !l.read && l.findings.length > 0 && (l.id === 'instrucoes' || l.id === 'codigo') && ` ${T.t('security.rep.earlier')}`}
          </p>
          {l.findings.length > 0 ? <FindingList list={l.findings} T={T} /> : l.read && <p className={s.empty}>{T.t('security.rep.empty')}</p>}
          {l.id === 'pacotes' && packages && (
            <>
              <ul>
                {packages.lines.map((x) => (
                  <li key={x.package}>
                    <code>{x.package}</code> {x.text}
                  </li>
                ))}
              </ul>
              <p className={s.note}>{packages.note}</p>
            </>
          )}
        </div>
      ))}
    </section>
  )
}

export function SecurityReport({ item, lang }: { item: Item; lang: Language }) {
  const T = createTranslator(lang)
  const other: Language = lang === 'en' ? 'pt' : 'en'
  return (
    <LegalShell lang={lang} otherHref={reportLink(item.id, other)} brand={publicConfig().brand.name}>
      <h1 className={legal.title}>{T.t('security.rep.title', { n: T.name(item) })}</h1>
      <div className={s.report}>
        {item.security ? (
          <>
            <Summary item={item} T={T} />
            <Analyzed item={item} T={T} />
            <Layers item={item} T={T} />
          </>
        ) : (
          <p>{T.t('security.rep.none')}</p>
        )}
        <p className={s.links}>
          <a href={lang === 'pt' ? ptRoute(itemRoute(item.id)) : `${itemRoute(item.id)}?lang=en`}>{T.t('security.rep.back')}</a>
          <a href={`/${PAGES.security[lang]}`}>{T.t('security.link')}</a>
        </p>
      </div>
    </LegalShell>
  )
}
